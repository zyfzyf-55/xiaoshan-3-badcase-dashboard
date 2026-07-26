import { nodeDb, type BoundStatement } from "./db";
import { mkdirSync, existsSync, writeFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/* ── Singleton DB + attachments ── */

let _db: ReturnType<typeof nodeDb> | null = null;

export function bindings() {
  if (!_db) _db = nodeDb();
  return { DB: _db, ATTACHMENTS: createAttachments() };
}

function attachmentsDir() {
  const dir = resolve(process.cwd(), ".data", "attachments");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

function createAttachments() {
  return {
    async put(key: string, data: ArrayBuffer | Buffer, opts?: { httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string> }) {
      const dir = attachmentsDir();
      const safe = key.replace(/[^\w.\-]/g, "_");
      const buf = data instanceof ArrayBuffer ? Buffer.from(new Uint8Array(data)) : Buffer.from(data as Buffer);
      writeFileSync(resolve(dir, safe), buf);
      const meta = {
        contentType: opts?.httpMetadata?.contentType || "application/octet-stream",
        originalName: opts?.customMetadata?.originalName || key,
      };
      writeFileSync(resolve(dir, safe + ".meta.json"), JSON.stringify(meta));
    },
    async get(key: string) {
      const dir = attachmentsDir();
      const safe = key.replace(/[^\w.\-]/g, "_");
      const filePath = resolve(dir, safe);
      if (!existsSync(filePath)) return null;
      const body = readFileSync(filePath);
      const metaPath = filePath + ".meta.json";
      const meta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, "utf-8")) : {};
      return {
        body,
        httpEtag: "",
        customMetadata: meta,
        writeHttpMetadata(headers: Headers) {
          if (meta.contentType) headers.set("content-type", meta.contentType);
        },
      };
    },
  };
}

export function parseJsonList(value: unknown) {
  try {
    return JSON.parse(String(value ?? "[]"));
  } catch {
    return [];
  }
}

/* ── ensureDatabase: idempotent table creation + seed ── */

let dbInitialized = false;

export async function ensureDatabase() {
  if (dbInitialized) return;
  dbInitialized = true;
  const db = bindings().DB;

  const createStmts: BoundStatement[] = [
    db.prepare(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      first_seen_at TEXT NOT NULL,
      last_login_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`).bind(),
    db.prepare(`CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    )`).bind(),
    db.prepare(`CREATE TABLE IF NOT EXISTS issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      project_id INTEGER NOT NULL,
      priority TEXT NOT NULL,
      submitter_id INTEGER NOT NULL,
      ddl TEXT NOT NULL,
      progress INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT '待分配',
      progress_text TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    )`).bind(),
    db.prepare(`CREATE TABLE IF NOT EXISTS issue_assignees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      assigned_by INTEGER,
      assigned_at TEXT NOT NULL
    )`).bind(),
    db.prepare(`CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL,
      kind TEXT NOT NULL DEFAULT 'file',
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      mime_type TEXT,
      size INTEGER,
      uploaded_by INTEGER,
      created_at TEXT NOT NULL
    )`).bind(),
    db.prepare(`CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL,
      author_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`).bind(),
    db.prepare(`CREATE TABLE IF NOT EXISTS activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL,
      actor_id INTEGER NOT NULL,
      action_type TEXT NOT NULL,
      action_text TEXT NOT NULL,
      metadata TEXT,
      created_at TEXT NOT NULL
    )`).bind(),
    // indexes
    db.prepare("CREATE INDEX IF NOT EXISTS issues_project_id_idx ON issues (project_id)").bind(),
    db.prepare("CREATE INDEX IF NOT EXISTS issues_submitter_id_idx ON issues (submitter_id)").bind(),
    db.prepare("CREATE INDEX IF NOT EXISTS issues_ddl_idx ON issues (ddl)").bind(),
    db.prepare("CREATE INDEX IF NOT EXISTS issues_priority_idx ON issues (priority)").bind(),
    db.prepare("CREATE INDEX IF NOT EXISTS issues_status_idx ON issues (status)").bind(),
    db.prepare("CREATE INDEX IF NOT EXISTS issues_created_at_idx ON issues (created_at)").bind(),
    db.prepare("CREATE INDEX IF NOT EXISTS issue_assignees_user_id_idx ON issue_assignees (user_id)").bind(),
    db.prepare("CREATE INDEX IF NOT EXISTS activities_created_at_idx ON activities (created_at)").bind(),
    // fix up legacy data
    db.prepare("UPDATE issues SET priority = 'P2' WHERE priority NOT IN ('P0', 'P1', 'P2')").bind(),
    db.prepare("UPDATE issues SET status = CASE WHEN progress <= 0 THEN '待分配' WHEN progress >= 100 THEN '已完成' ELSE '开发中' END").bind(),
  ];

  await db.batch(createStmts);

  // Seed projects if empty
  const projectCount = await db.prepare("SELECT COUNT(*) AS total FROM projects").bind().first<{ total: number }>();
  if (!projectCount?.total) {
    const now = new Date().toISOString();
    const defaultProjects = [
      "小闪3.0-商品", "小闪3.0-商家", "小闪3.0-搜索",
      "小闪3.0-数据", "小闪3.0-营销", "小闪3.0-项目管理", "通用",
    ];
    await db.batch(
      defaultProjects.map((name) =>
        db.prepare("INSERT INTO projects (name, is_active, created_by, created_at, updated_at) VALUES (?, 1, 'system', ?, ?)")
          .bind(name, now, now)
      )
    );
  }
}

/* ── User upsert ── */

export async function upsertUser(accountId: string, displayName: string) {
  const db = bindings().DB;
  const now = new Date().toISOString();
  const existing = await db.prepare("SELECT id FROM users WHERE account_id = ?").bind(accountId).first<{ id: number }>();
  if (existing) {
    await db.prepare("UPDATE users SET display_name = ?, last_login_at = ?, updated_at = ? WHERE account_id = ?")
      .bind(displayName, now, now, accountId).run();
    return existing.id;
  }
  const result = await db.prepare("INSERT INTO users (account_id, display_name, is_active, first_seen_at, last_login_at, created_at, updated_at) VALUES (?, ?, 1, ?, ?, ?, ?)")
    .bind(accountId, displayName, now, now, now, now).run();
  return result.meta.last_row_id!;
}

export async function getUserIdByAccountId(accountId: string): Promise<number | null> {
  const db = bindings().DB;
  const row = await db.prepare("SELECT id FROM users WHERE account_id = ?").bind(accountId).first<{ id: number }>();
  return row?.id ?? null;
}

/* ── Issue view helpers ── */

export interface IssueRow {
  id: number;
  type: string;
  title: string;
  description: string | null;
  project_id: number;
  priority: string;
  submitter_id: number;
  ddl: string;
  progress: number;
  status: string;
  progress_text: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  project_name: string;
  submitter_name: string;
}

export interface FrontendIssue {
  id: number;
  type: "badcase" | "需求";
  title: string;
  description: string;
  project: string;
  projectId: number;
  priority: "P0" | "P1" | "P2";
  submitter: string;
  submitterId: number;
  submittedAt: string;
  assignees: string[];
  assigneeIds: number[];
  ddl: string;
  status: "待分配" | "开发中" | "已完成";
  progress: number;
  progressText: string;
  attachments: FrontendAttachment[];
  updatedAt: string;
}

export interface FrontendAttachment {
  key: string;
  name: string;
  size: number;
  type: string;
  url: string;
}

export async function getFullIssues(): Promise<FrontendIssue[]> {
  const db = bindings().DB;
  const issuesResult = await db.prepare(`
    SELECT i.*, p.name AS project_name, u.display_name AS submitter_name
    FROM issues i
    LEFT JOIN projects p ON i.project_id = p.id
    LEFT JOIN users u ON i.submitter_id = u.id
    WHERE i.deleted_at IS NULL
    ORDER BY CASE i.priority WHEN 'P0' THEN 0 WHEN 'P1' THEN 1 WHEN 'P2' THEN 2 ELSE 3 END, i.created_at DESC
  `).bind().all();

  const issueIds = issuesResult.results.map((r: Record<string, unknown>) => r.id as number);
  if (!issueIds.length) return [];

  const placeholders = issueIds.map(() => "?").join(",");
  const assigneesResult = await db.prepare(`
    SELECT ia.issue_id, ia.user_id, u.display_name
    FROM issue_assignees ia
    LEFT JOIN users u ON ia.user_id = u.id
    WHERE ia.issue_id IN (${placeholders})
  `).bind(...issueIds).all();

  const attachmentsResult = await db.prepare(`
    SELECT * FROM attachments WHERE issue_id IN (${placeholders})
  `).bind(...issueIds).all();

  const assigneesByIssue = new Map<number, { userId: number; displayName: string }[]>();
  for (const row of assigneesResult.results as Record<string, unknown>[]) {
    const issueId = row.issue_id as number;
    if (!assigneesByIssue.has(issueId)) assigneesByIssue.set(issueId, []);
    assigneesByIssue.get(issueId)!.push({ userId: row.user_id as number, displayName: row.display_name as string });
  }

  const attachmentsByIssue = new Map<number, FrontendAttachment[]>();
  for (const row of attachmentsResult.results as Record<string, unknown>[]) {
    const issueId = row.issue_id as number;
    if (!attachmentsByIssue.has(issueId)) attachmentsByIssue.set(issueId, []);
    attachmentsByIssue.get(issueId)!.push({
      key: String(row.id),
      name: row.name as string,
      size: (row.size as number) || 0,
      type: (row.kind as string) || "file",
      url: row.url as string,
    });
  }

  return issuesResult.results.map((row: Record<string, unknown>) => {
    const issueId = row.id as number;
    const assigneeData = assigneesByIssue.get(issueId) || [];
    const issueAttachments = attachmentsByIssue.get(issueId) || [];
    return {
      id: issueId,
      type: row.type as "badcase" | "需求",
      title: row.title as string,
      description: (row.description as string) || "",
      project: (row.project_name as string) || "",
      projectId: row.project_id as number,
      priority: row.priority as "P0" | "P1" | "P2",
      submitter: (row.submitter_name as string) || "",
      submitterId: row.submitter_id as number,
      submittedAt: row.created_at as string,
      assignees: assigneeData.map((a) => a.displayName),
      assigneeIds: assigneeData.map((a) => a.userId),
      ddl: row.ddl as string,
      status: row.status as "待分配" | "开发中" | "已完成",
      progress: row.progress as number,
      progressText: (row.progress_text as string) || "",
      attachments: issueAttachments,
      updatedAt: row.updated_at as string,
    };
  });
}

export async function getFullComments(): Promise<Array<{ id: number; issueId: number; author: string; authorId: number; content: string; createdAt: string }>> {
  const db = bindings().DB;
  const result = await db.prepare(`
    SELECT c.*, u.display_name AS author_name
    FROM comments c
    LEFT JOIN users u ON c.author_id = u.id
    ORDER BY c.created_at DESC
  `).bind().all();
  return result.results.map((row: Record<string, unknown>) => ({
    id: row.id as number,
    issueId: row.issue_id as number,
    author: (row.author_name as string) || "",
    authorId: row.author_id as number,
    content: row.content as string,
    createdAt: row.created_at as string,
  }));
}

export async function getFullActivities(): Promise<Array<{ id: number; issueId: number; author: string; actorId: number; action: string; createdAt: string }>> {
  const db = bindings().DB;
  const result = await db.prepare(`
    SELECT a.*, u.display_name AS actor_name
    FROM activities a
    LEFT JOIN users u ON a.actor_id = u.id
    ORDER BY a.created_at DESC
    LIMIT 200
  `).bind().all();
  return result.results.map((row: Record<string, unknown>) => ({
    id: row.id as number,
    issueId: row.issue_id as number,
    author: (row.actor_name as string) || "",
    actorId: row.actor_id as number,
    action: row.action_text as string,
    createdAt: row.created_at as string,
  })).reverse();
}

export async function getActiveUsers(): Promise<Array<{ id: number; accountId: string; displayName: string; isActive: boolean }>> {
  const db = bindings().DB;
  const result = await db.prepare("SELECT id, account_id, display_name, is_active FROM users WHERE is_active = 1 ORDER BY display_name").bind().all();
  return result.results.map((row: Record<string, unknown>) => ({
    id: row.id as number,
    accountId: row.account_id as string,
    displayName: row.display_name as string,
    isActive: row.is_active === 1,
  }));
}

export async function getActiveProjects(): Promise<Array<{ id: number; name: string }>> {
  const db = bindings().DB;
  const result = await db.prepare("SELECT id, name FROM projects WHERE is_active = 1 AND deleted_at IS NULL ORDER BY name").bind().all();
  return result.results.map((row: Record<string, unknown>) => ({
    id: row.id as number,
    name: row.name as string,
  }));
}

export function statusFromProgress(progress: number): string {
  if (progress <= 0) return "待分配";
  if (progress >= 100) return "已完成";
  return "开发中";
}
