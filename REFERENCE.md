# 小闪 3.0 · Badcase & 需求管理台账 — 参考代码（单文件汇编）

> 本文件由 handoff 项目合并而成，**保留全部 UX/UI、交互逻辑与数据库逻辑**，供 nocode 平台作为参考。
> 文件不可直接运行，仅作产品 / 技术规格说明。各原始文件路径标注在每节代码块上方。
>
> 已省略：构建配置（next/vite/drizzle/eslint/tsconfig）、Cloudflare Worker 入口、
> 模板残留示例（examples/d1）、过时的 Drizzle 迁移与单元测试。这些与产品规格无关。
>
## 目录
1. 依赖清单 — package.json
2. 数据库 Schema — db/schema.ts
3. 数据库连接层 — lib/db.ts
4. 数据访问层 — lib/data.ts
5. 认证 — app/chatgpt-auth.ts
6. 入口 — app/layout.tsx / app/page.tsx
7. API 路由
   - 7.1 认证 — app/api/auth/me/route.ts
   - 7.2 用户 — app/api/users/route.ts
   - 7.3 项目 — app/api/projects/route.ts
   - 7.4 记录集合 — app/api/issues/route.ts
   - 7.5 记录详情 — app/api/issues/[id]/route.ts
   - 7.6 评论 — app/api/issues/[id]/comments/route.ts
   - 7.7 附件上传 — app/api/attachments/route.ts
   - 7.8 附件读取 — app/api/attachments/[key]/route.ts
   - 7.9 链接预览 — app/api/link-preview/route.ts
8. 前端组件 — app/Dashboard.tsx
9. 全局样式 — app/globals.css

---

## 1. 依赖清单 — package.json

```json
{
  "name": "site-creator-vinext-starter",
  "version": "0.1.0",
  "private": true,
  "engines": {
    "node": ">=22.13.0"
  },
  "scripts": {
    "dev": "WRANGLER_LOG_PATH=.wrangler/wrangler.log vinext dev",
    "build": "next build",
    "start": "next start -H 0.0.0.0 -p 3000",
    "test": "npm run build && node --test tests/rendered-html.test.mjs",
    "lint": "eslint . --ignore-pattern dist --ignore-pattern .next",
    "db:generate": "drizzle-kit generate"
  },
  "dependencies": {
    "@libsql/client": "^0.14.0",
    "drizzle-orm": "0.45.2",
    "lucide-react": "^1.26.0",
    "next": "16.2.6",
    "react": "19.2.6",
    "react-dom": "19.2.6",
    "xlsx": "^0.18.5"
  },
  "devDependencies": {
    "@cloudflare/vite-plugin": "1.37.1",
    "@tailwindcss/postcss": "4.2.1",
    "@types/node": "22.19.19",
    "@types/react": "19.2.14",
    "@types/react-dom": "19.2.3",
    "@vitejs/plugin-react": "6.0.2",
    "@vitejs/plugin-rsc": "0.5.26",
    "drizzle-kit": "0.31.10",
    "eslint": "9.39.4",
    "eslint-config-next": "16.2.6",
    "react-server-dom-webpack": "19.2.6",
    "tailwindcss": "4.2.1",
    "typescript": "5.9.3",
    "vinext": "0.0.50",
    "vite": "8.0.13",
    "wrangler": "4.92.0"
  },
  "type": "module"
}
```

---

## 2. 数据库 Schema — db/schema.ts

```ts
import { integer, sqliteTable, text, index } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: text("account_id").notNull().unique(),
  displayName: text("display_name").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  firstSeenAt: text("first_seen_at").notNull(),
  lastLoginAt: text("last_login_at").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const projects = sqliteTable("projects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdBy: text("created_by").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  deletedAt: text("deleted_at"),
});

export const issues = sqliteTable("issues", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  type: text("type").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  projectId: integer("project_id").notNull(),
  priority: text("priority").notNull(),
  submitterId: integer("submitter_id").notNull(),
  ddl: text("ddl").notNull(),
  progress: integer("progress").notNull().default(0),
  status: text("status").notNull().default("待分配"),
  progressText: text("progress_text").notNull().default(""),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  deletedAt: text("deleted_at"),
}, (table) => [
  index("issues_project_id_idx").on(table.projectId),
  index("issues_submitter_id_idx").on(table.submitterId),
  index("issues_ddl_idx").on(table.ddl),
  index("issues_priority_idx").on(table.priority),
  index("issues_status_idx").on(table.status),
  index("issues_created_at_idx").on(table.createdAt),
]);

export const issueAssignees = sqliteTable("issue_assignees", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  issueId: integer("issue_id").notNull(),
  userId: integer("user_id").notNull(),
  assignedBy: integer("assigned_by"),
  assignedAt: text("assigned_at").notNull(),
}, (table) => [
  index("issue_assignees_user_id_idx").on(table.userId),
]);

export const attachments = sqliteTable("attachments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  issueId: integer("issue_id").notNull(),
  kind: text("kind").notNull(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  mimeType: text("mime_type"),
  size: integer("size"),
  uploadedBy: integer("uploaded_by"),
  createdAt: text("created_at").notNull(),
});

export const comments = sqliteTable("comments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  issueId: integer("issue_id").notNull(),
  authorId: integer("author_id").notNull(),
  content: text("content").notNull(),
  createdAt: text("created_at").notNull(),
});

export const activities = sqliteTable("activities", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  issueId: integer("issue_id").notNull(),
  actorId: integer("actor_id").notNull(),
  actionType: text("action_type").notNull(),
  actionText: text("action_text").notNull(),
  metadata: text("metadata"),
  createdAt: text("created_at").notNull(),
}, (table) => [
  index("activities_created_at_idx").on(table.createdAt),
]);
```

---

## 3. 数据库连接层 — lib/db.ts

```ts
/**
 * Node-compatible database layer using @libsql/client (pure JS SQLite).
 * Provides D1-compatible API: .prepare(sql).bind(...args).run()/.all()/.first()
 * and .batch([boundStatements]).
 * Persists to .data/app.db
 */

import { createClient, type Client } from "@libsql/client";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

export interface BoundStatement {
  run(): Promise<{ meta: { last_row_id?: number; changes?: number } }>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  _sql: string;
  _args: unknown[];
}

export interface PreparedStatement {
  bind(...params: unknown[]): BoundStatement;
}

export interface DbClient {
  prepare(sql: string): PreparedStatement;
  batch(items: BoundStatement[]): Promise<void>;
}

let clientInstance: Client | null = null;

function getClient(): Client {
  if (clientInstance) return clientInstance;
  const dataDir = resolve(process.cwd(), ".data");
  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
  const dbPath = resolve(dataDir, "app.db");
  clientInstance = createClient({ url: `file:${dbPath}` });
  return clientInstance;
}

function toLibsqlArgs(args: unknown[]): (string | number | null | Uint8Array | boolean)[] {
  return args.map((a) => {
    if (a === undefined) return null;
    if (a === null || typeof a === 'string' || typeof a === 'number' || typeof a === 'boolean' || a instanceof Uint8Array) return a;
    return String(a);
  });
}

function makeBound(client: Client, sql: string, args: unknown[]): BoundStatement {
  return {
    _sql: sql,
    _args: args,
    async run() {
      const res = await client.execute({ sql, args: toLibsqlArgs(args) });
      return {
        meta: {
          last_row_id: res.lastInsertRowid != null ? Number(res.lastInsertRowid) : undefined,
          changes: res.rowsAffected ?? 0,
        },
      };
    },
    async all<T = Record<string, unknown>>() {
      const res = await client.execute({ sql, args: toLibsqlArgs(args) });
      return { results: res.rows as T[] };
    },
    async first<T = Record<string, unknown>>() {
      const res = await client.execute({ sql, args: toLibsqlArgs(args) });
      return (res.rows[0] as T) ?? null;
    },
  };
}

export function nodeDb(): DbClient {
  const client = getClient();
  return {
    prepare(sql: string) {
      return {
        bind(...params: unknown[]) {
          return makeBound(client, sql, params);
        },
      };
    },
    async batch(items: BoundStatement[]) {
      // Execute sequentially; libsql client batch expects sql+args pairs
      const stmts = items.map((item) => ({
        sql: item._sql,
        args: toLibsqlArgs(item._args),
      }));
      await client.batch(stmts, "write");
    },
  };
}
```

---

## 4. 数据访问层 — lib/data.ts

```ts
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
```

---

## 5. 认证 — app/chatgpt-auth.ts

```ts
import { headers } from "next/headers";
import { cookies } from "next/headers";

export type ChatGPTUser = {
  displayName: string;
  email: string;
  fullName: string | null;
};

function safeDecodeURIComponent(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

interface SsoProfile {
  login?: string;
  mis?: string;
  name?: string;
  cnName?: string;
  email?: string;
  empId?: string;
}

/**
 * 通过 ssoid cookie 调用美团 SSO 接口获取用户信息
 */
async function fetchSsoProfile(ssoid: string): Promise<SsoProfile | null> {
  try {
    const res = await fetch("https://ssosv.sankuai.com/api/profile", {
      headers: {
        cookie: `ssoid=${ssoid}`,
        accept: "application/json",
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = await res.json() as SsoProfile;
    return data;
  } catch {
    return null;
  }
}

/**
 * 在 CatPaw cloudnative 环境中，优先读取 SSO 网关注入的请求头；
 * 如果没有（直接访问 database.sankuai.com 域名），则尝试通过 ssoid cookie
 * 调用美团 SSO 接口获取用户身份。
 */
export async function getChatGPTUser(): Promise<ChatGPTUser | null> {
  const requestHeaders = await headers();
  const requestCookies = await cookies();

  // 1. 尝试从 SSO 网关注入的请求头读取
  const headerEmail =
    requestHeaders.get("oai-authenticated-user-email") ||
    requestHeaders.get("x-sso-email") ||
    requestHeaders.get("x-mis") ||
    requestHeaders.get("x-employee-email") ||
    "";

  const headerFullNameRaw =
    requestHeaders.get("oai-authenticated-user-full-name") ||
    requestHeaders.get("x-sso-username") ||
    requestHeaders.get("x-employee-name") ||
    requestHeaders.get("x-display-name") ||
    "";

  const encoding = requestHeaders.get("oai-authenticated-user-full-name-encoding");
  const headerFullName =
    headerFullNameRaw &&
    (encoding === "percent-encoded-utf-8" || /%[0-9A-Fa-f]{2}/.test(headerFullNameRaw))
      ? safeDecodeURIComponent(headerFullNameRaw)
      : headerFullNameRaw || null;

  if (headerEmail || headerFullName) {
    const account = headerEmail || headerFullName || "";
    const display = headerFullName || headerEmail || account;
    return {
      displayName: display,
      email: account,
      fullName: headerFullName ?? null,
    };
  }

  // 2. 尝试通过 ssoid cookie 调用 SSO 接口获取用户信息
  const ssoid = requestCookies.get("ssoid")?.value;
  if (ssoid) {
    const profile = await fetchSsoProfile(ssoid);
    if (profile) {
      const mis = profile.login || profile.mis || profile.email || "";
      const name = profile.name || profile.cnName || profile.login || "";
      if (mis || name) {
        return {
          displayName: name || mis,
          email: mis,
          fullName: name || null,
        };
      }
    }
  }

  return null;
}

export async function requireChatGPTUser(
  returnTo: string,
): Promise<ChatGPTUser> {
  const user = await getChatGPTUser();
  if (user) return user;
  throw new Error("UNAUTHENTICATED");
}

export function chatGPTSignInPath(returnTo: string): string {
  return `https://ssosv.sankuai.com/sson/login?service=${encodeURIComponent(returnTo)}`;
}

export function chatGPTSignOutPath(returnTo = "/"): string {
  return `https://ssosv.sankuai.com/sson/logout?service=${encodeURIComponent(returnTo)}`;
}
```

---

## 6. 入口 — app/layout.tsx

```tsx
import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host") || "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
  const image = `${protocol}://${host}/og.png`;
  return {
    title: { default: "小闪 3.0 · Badcase & 需求管理台账", template: "%s · 小闪 3.0" },
    description: "Badcase 收集、需求分配、进度跟踪与组会看板一体化管理工具。",
    icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
    openGraph: {
      type: "website",
      title: "小闪 3.0 · Badcase & 需求管理台账",
      description: "让每一项问题都有明确去向。",
      images: [{ url: image, width: 1792, height: 1024, alt: "小闪 3.0 Badcase 与需求管理台账" }],
    },
    twitter: { card: "summary_large_image", title: "小闪 3.0 · Badcase & 需求管理台账", description: "让每一项问题都有明确去向。", images: [image] },
  };
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
```

### app/page.tsx

```tsx
import type { Metadata } from "next";
import Dashboard from "./Dashboard";

export const metadata: Metadata = {
  title: "小闪 3.0 · Badcase & 需求管理台账",
  description: "统一收集、分配和跟踪小闪 3.0 项目中的 Badcase 与需求。",
};

export default function Home() {
  return <Dashboard />;
}
```

---

## 7. API 路由

### 7.1 认证 — app/api/auth/me/route.ts

```ts
import { NextResponse } from "next/server";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { ensureDatabase, upsertUser, bindings } from "../../../../lib/data";

export async function GET() {
  await ensureDatabase();
  const chatGptUser = await getChatGPTUser();

  if (!chatGptUser) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  // Upsert the user into our users table
  const accountId = chatGptUser.email;
  const displayName = chatGptUser.displayName;
  const userId = await upsertUser(accountId, displayName);

  // Get full user info
  const db = bindings().DB;
  const user = await db.prepare("SELECT id, account_id, display_name, is_active, first_seen_at, last_login_at FROM users WHERE id = ?").bind(userId).first();

  return NextResponse.json({
    authenticated: true,
    user: {
      id: (user as Record<string, unknown>)?.id ?? userId,
      accountId: (user as Record<string, unknown>)?.account_id ?? accountId,
      displayName: (user as Record<string, unknown>)?.display_name ?? displayName,
      isActive: (user as Record<string, unknown>)?.is_active ?? true,
    },
  });
}
```

### 7.2 用户 — app/api/users/route.ts

```ts
import { NextResponse } from "next/server";
import { ensureDatabase, getActiveUsers, bindings, upsertUser } from "../../../lib/data";

export async function GET() {
  await ensureDatabase();
  const users = await getActiveUsers();
  return NextResponse.json({ users });
}

export async function POST(request: Request) {
  await ensureDatabase();
  const payload = await request.json() as { accountId?: string; displayName?: string };
  if (!payload.accountId || !payload.displayName) {
    return NextResponse.json({ error: "accountId 和 displayName 不能为空" }, { status: 400 });
  }
  const userId = await upsertUser(payload.accountId, payload.displayName);
  const db = bindings().DB;
  const row = await db.prepare("SELECT id, account_id, display_name, is_active, first_seen_at, last_login_at FROM users WHERE id = ?").bind(userId).first();
  return NextResponse.json({ user: row }, { status: 201 });
}
```

### 7.3 项目 — app/api/projects/route.ts

```ts
import { NextResponse } from "next/server";
import { ensureDatabase, getActiveProjects, bindings } from "../../../lib/data";

export async function GET() {
  await ensureDatabase();
  const projects = await getActiveProjects();
  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  await ensureDatabase();
  const payload = await request.json() as { name?: string; createdBy?: string };
  const name = (payload.name || "").trim();
  if (!name) return NextResponse.json({ error: "项目名称不能为空" }, { status: 400 });
  const db = bindings().DB;

  // Check for duplicate active project name
  const existing = await db.prepare("SELECT id FROM projects WHERE name = ? AND is_active = 1 AND deleted_at IS NULL").bind(name).first();
  if (existing) return NextResponse.json({ error: "项目名称已存在" }, { status: 409 });

  const now = new Date().toISOString();
  const result = await db.prepare("INSERT INTO projects (name, is_active, created_by, created_at, updated_at) VALUES (?, 1, ?, ?, ?)")
    .bind(name, payload.createdBy || "system", now, now).run();

  const project = await db.prepare("SELECT id, name FROM projects WHERE id = ?").bind(result.meta.last_row_id).first();
  return NextResponse.json({ project }, { status: 201 });
}

export async function DELETE(request: Request) {
  await ensureDatabase();
  const payload = await request.json() as { id?: number };
  const id = Number(payload.id || 0);
  if (!id) return NextResponse.json({ error: "请提供项目 ID" }, { status: 400 });
  const db = bindings().DB;
  const now = new Date().toISOString();

  // Soft delete
  await db.prepare("UPDATE projects SET is_active = 0, deleted_at = ?, updated_at = ? WHERE id = ?")
    .bind(now, now, id).run();

  return NextResponse.json({ success: true });
}
```

### 7.4 记录集合 — app/api/issues/route.ts

```ts
import { NextResponse } from "next/server";
import { ensureDatabase, getFullIssues, getFullComments, getFullActivities, bindings, statusFromProgress } from "../../../lib/data";

export async function GET() {
  await ensureDatabase();
  const [issues, comments, activities] = await Promise.all([
    getFullIssues(),
    getFullComments(),
    getFullActivities(),
  ]);
  return NextResponse.json({ issues, comments, activities });
}

export async function POST(request: Request) {
  await ensureDatabase();
  const db = bindings().DB;
  const payload = await request.json() as Record<string, unknown>;
  const ddl = String(payload.ddl || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ddl)) {
    return NextResponse.json({ error: "DDL 为必填项" }, { status: 400 });
  }
  const now = new Date().toISOString();
  const progress = Math.min(100, Math.max(0, Number(payload.progress || 0)));
  const status = statusFromProgress(progress);
  const projectId = Number(payload.projectId || payload.project_id || 0);
  const submitterId = Number(payload.submitterId || payload.submitter_id || 0);
  if (!submitterId) {
    return NextResponse.json({ error: "提出人不能为空" }, { status: 400 });
  }

  const result = await db.prepare(`INSERT INTO issues
    (type,title,description,project_id,priority,submitter_id,ddl,progress,status,progress_text,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
    .bind(
      payload.type, payload.title, payload.description || null, projectId, payload.priority,
      submitterId, ddl, progress, status,
      payload.progressText || "", now, now,
    ).run();
  const issueId = result.meta.last_row_id;

  // Insert assignees
  const assigneeIds: number[] = Array.isArray(payload.assigneeIds) ? payload.assigneeIds.map(Number) : [];
  if (assigneeIds.length) {
    await db.batch(
      assigneeIds.map((userId) =>
        db.prepare("INSERT INTO issue_assignees (issue_id, user_id, assigned_by, assigned_at) VALUES (?, ?, ?, ?)")
          .bind(issueId, userId, submitterId, now)
      )
    );
  }

  // Insert attachments
  const attachments: Array<{ key?: string; name?: string; size?: number; type?: string; url?: string }> = Array.isArray(payload.attachments) ? payload.attachments : [];
  if (attachments.length) {
    await db.batch(
      attachments.map((file) =>
        db.prepare("INSERT INTO attachments (issue_id, kind, name, url, mime_type, size, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
          .bind(issueId, file.type || "file", file.name || "", file.url || "", null, file.size || 0, submitterId, now)
      )
    );
  }

  // Insert activity
  await db.prepare("INSERT INTO activities (issue_id, actor_id, action_type, action_text, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(issueId, submitterId, "create", "创建了记录", now).run();

  // Return the full issue list for convenience
  const issues = await getFullIssues();
  const newIssue = issues.find((i) => i.id === issueId);
  return NextResponse.json({ issue: newIssue }, { status: 201 });
}

export async function DELETE(request: Request) {
  await ensureDatabase();
  const payload = await request.json() as { ids?: unknown[]; actorId?: unknown };
  const ids = [...new Set((payload.ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))];
  if (!ids.length) return NextResponse.json({ error: "请选择要删除的记录" }, { status: 400 });
  const db = bindings().DB;
  const now = new Date().toISOString();
  const actorId = Number(payload.actorId || 0);
  const placeholders = ids.map(() => "?").join(",");

  // Soft delete issues
  await db.prepare(`UPDATE issues SET deleted_at = ?, updated_at = ? WHERE id IN (${placeholders})`)
    .bind(now, now, ...ids).run();

  // Delete related comments and activities (hard delete for cleanup)
  await db.batch([
    db.prepare(`DELETE FROM comments WHERE issue_id IN (${placeholders})`).bind(...ids),
    db.prepare(`DELETE FROM activities WHERE issue_id IN (${placeholders})`).bind(...ids),
    db.prepare(`DELETE FROM issue_assignees WHERE issue_id IN (${placeholders})`).bind(...ids),
    db.prepare(`DELETE FROM attachments WHERE issue_id IN (${placeholders})`).bind(...ids),
  ]);

  // Log deletion activity for each
  if (actorId) {
    await db.batch(
      ids.map((id) =>
        db.prepare("INSERT INTO activities (issue_id, actor_id, action_type, action_text, created_at) VALUES (?, ?, ?, ?, ?)")
          .bind(id, actorId, "delete", "删除了记录", now)
      )
    );
  }

  return NextResponse.json({ deleted: ids });
}
```

### 7.5 记录详情 — app/api/issues/[id]/route.ts

```ts
import { NextResponse } from "next/server";
import { ensureDatabase, bindings, statusFromProgress, getFullIssues } from "../../../../lib/data";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureDatabase();
  const { id } = await context.params;
  const payload = await request.json() as Record<string, unknown>;
  const db = bindings().DB;
  const current = await db.prepare("SELECT * FROM issues WHERE id = ? AND deleted_at IS NULL").bind(id).first<Record<string, unknown>>();
  if (!current) return NextResponse.json({ error: "记录不存在" }, { status: 404 });

  const now = new Date().toISOString();
  const actorId = Number(payload.actorId || current.submitter_id);

  // Compute progress and status
  const progress = payload.progress !== undefined
    ? Math.min(100, Math.max(0, Number(payload.progress)))
    : Number(current.progress);
  const status = statusFromProgress(progress);

  // Build update fields
  const type = payload.type !== undefined ? payload.type : current.type;
  const title = payload.title !== undefined ? payload.title : current.title;
  const description = payload.description !== undefined ? payload.description : current.description;
  const projectId = payload.projectId !== undefined ? Number(payload.projectId) : Number(current.project_id);
  const priority = payload.priority !== undefined ? payload.priority : current.priority;
  const ddl = payload.ddl !== undefined ? payload.ddl : current.ddl;
  const progressText = payload.progressText !== undefined ? payload.progressText : current.progress_text;

  await db.prepare(`UPDATE issues SET type=?,title=?,description=?,project_id=?,priority=?,ddl=?,status=?,progress=?,progress_text=?,updated_at=? WHERE id=?`)
    .bind(type, title, description, projectId, priority, ddl, status, progress, progressText, now, id).run();

  // Update assignees if provided
  if (payload.assigneeIds !== undefined) {
    const newAssigneeIds: number[] = (payload.assigneeIds as number[]).map(Number).filter((n) => n > 0);
    // Delete existing assignees
    await db.prepare("DELETE FROM issue_assignees WHERE issue_id = ?").bind(id).run();
    // Insert new assignees
    if (newAssigneeIds.length) {
      await db.batch(
        newAssigneeIds.map((userId) =>
          db.prepare("INSERT INTO issue_assignees (issue_id, user_id, assigned_by, assigned_at) VALUES (?, ?, ?, ?)")
            .bind(id, userId, actorId, now)
        )
      );
    }
  }

  // Update attachments if provided
  if (payload.attachments !== undefined) {
    const newAttachments = payload.attachments as Array<{ key?: string; name?: string; size?: number; type?: string; url?: string }>;
    // Delete existing attachments from DB
    await db.prepare("DELETE FROM attachments WHERE issue_id = ?").bind(id).run();
    // Insert new attachments
    if (newAttachments.length) {
      await db.batch(
        newAttachments.map((file) =>
          db.prepare("INSERT INTO attachments (issue_id, kind, name, url, mime_type, size, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
            .bind(id, file.type || "file", file.name || "", file.url || "", null, file.size || 0, actorId, now)
        )
      );
    }
  }

  // Log activity
  let actionText = "更新了记录";
  const oldStatus = current.status as string;
  if (status !== oldStatus) {
    actionText = `进度更新为 ${progress}%，状态自动变为「${status}」`;
  } else if (payload.assigneeIds !== undefined) {
    // Get the new assignee names for the activity text
    const assigneeNames = payload.assigneeIds as number[];
    if (assigneeNames.length) {
      const placeholders = assigneeNames.map(() => "?").join(",");
      const nameResult = await db.prepare(`SELECT display_name FROM users WHERE id IN (${placeholders})`).bind(...assigneeNames).all();
      const names = nameResult.results.map((r: Record<string, unknown>) => r.display_name as string).join("、");
      actionText = `转派给 ${names || "待分配"}`;
    } else {
      actionText = "转派给 待分配";
    }
  } else if (payload.progress !== undefined && Number(payload.progress) !== Number(current.progress)) {
    actionText = `进度更新为 ${progress}%`;
  }

  await db.prepare("INSERT INTO activities (issue_id, actor_id, action_type, action_text, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, actorId, "update", actionText, now).run();

  // Return updated issue from full query
  const allIssues = await getFullIssues();
  const updated = allIssues.find((i) => i.id === Number(id));
  return NextResponse.json({ issue: updated || null });
}

export async function DELETE(_: Request, context: { params: Promise<{ id: string }> }) {
  await ensureDatabase();
  const { id } = await context.params;
  const db = bindings().DB;
  const current = await db.prepare("SELECT id FROM issues WHERE id = ? AND deleted_at IS NULL").bind(id).first();
  if (!current) return NextResponse.json({ error: "记录不存在" }, { status: 404 });
  const now = new Date().toISOString();
  // Soft delete
  await db.prepare("UPDATE issues SET deleted_at = ?, updated_at = ? WHERE id = ?").bind(now, now, id).run();
  // Clean up related records
  await db.batch([
    db.prepare("DELETE FROM comments WHERE issue_id = ?").bind(id),
    db.prepare("DELETE FROM activities WHERE issue_id = ?").bind(id),
    db.prepare("DELETE FROM issue_assignees WHERE issue_id = ?").bind(id),
    db.prepare("DELETE FROM attachments WHERE issue_id = ?").bind(id),
  ]);
  return NextResponse.json({ deleted: [Number(id)] });
}
```

### 7.6 评论 — app/api/issues/[id]/comments/route.ts

```ts
import { NextResponse } from "next/server";
import { ensureDatabase, bindings } from "../../../../../lib/data";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  await ensureDatabase();
  const { id } = await context.params;
  const payload = await request.json() as { authorId?: number; content?: string };
  if (!payload.content?.trim()) return NextResponse.json({ error: "评论不能为空" }, { status: 400 });
  const db = bindings().DB;
  const now = new Date().toISOString();
  const authorId = Number(payload.authorId || 0);
  if (!authorId) return NextResponse.json({ error: "作者不能为空" }, { status: 400 });

  const result = await db.prepare("INSERT INTO comments (issue_id, author_id, content, created_at) VALUES (?, ?, ?, ?)")
    .bind(id, authorId, payload.content.trim(), now).run();

  // Get author name
  const authorRow = await db.prepare("SELECT display_name FROM users WHERE id = ?").bind(authorId).first<{ display_name: string }>();
  const authorName = authorRow?.display_name || "";

  await db.prepare("INSERT INTO activities (issue_id, actor_id, action_type, action_text, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, authorId, "comment", "追加了处理备注", now).run();

  return NextResponse.json({
    comment: {
      id: result.meta.last_row_id,
      issueId: Number(id),
      author: authorName,
      authorId,
      content: payload.content.trim(),
      createdAt: now,
    },
  }, { status: 201 });
}
```

### 7.7 附件上传 — app/api/attachments/route.ts

```ts
import { NextResponse } from "next/server";
import { bindings } from "../../../lib/data";

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "请选择文件" }, { status: 400 });
  if (file.size > 10 * 1024 * 1024) return NextResponse.json({ error: "单个附件不能超过 10MB" }, { status: 400 });
  const safeName = file.name.replace(/[^\w.\-\u4e00-\u9fa5]/g, "_");
  const key = `${Date.now()}-${crypto.randomUUID()}-${safeName}`;
  await bindings().ATTACHMENTS.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type || "application/octet-stream" },
    customMetadata: { originalName: file.name },
  });
  return NextResponse.json({ attachment: { key, name: file.name, size: file.size, type: file.type || "application/octet-stream", url: `/api/attachments/${encodeURIComponent(key)}` } }, { status: 201 });
}
```

### 7.8 附件读取 — app/api/attachments/[key]/route.ts

```ts
import { bindings } from "../../../../lib/data";

export async function GET(_request: Request, context: { params: Promise<{ key: string }> }) {
  const { key } = await context.params;
  const object = await bindings().ATTACHMENTS.get(decodeURIComponent(key));
  if (!object) return new Response("Not found", { status: 404 });
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("content-disposition", `inline; filename*=UTF-8''${encodeURIComponent(object.customMetadata?.originalName || key)}`);
  return new Response(object.body, { headers });
}
```

### 7.9 链接预览 — app/api/link-preview/route.ts

```ts
import { NextResponse } from "next/server";

function decodeHtml(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

export async function POST(request: Request) {
  const payload = await request.json() as { url?: string };
  let url: URL;
  try {
    url = new URL(String(payload.url || ""));
  } catch {
    return NextResponse.json({ error: "链接格式不正确" }, { status: 400 });
  }
  if (url.protocol !== "https:" || url.hostname !== "km.sankuai.com") {
    return NextResponse.json({ title: url.hostname || "链接" });
  }

  try {
    const response = await fetch(url.toString(), {
      headers: { accept: "text/html", "user-agent": "Xiaoshan-Issue-Dashboard/1.0" },
      redirect: "follow",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error("preview failed");
    const html = await response.text();
    const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1]
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)?.[1];
    const htmlTitle = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
    const title = decodeHtml(String(ogTitle || htmlTitle || "").replace(/\s+/g, " ").trim());
    if (title && !/登录|login|sso/i.test(title)) return NextResponse.json({ title });
  } catch {
    // Authentication or network restrictions may prevent title resolution.
  }
  return NextResponse.json({ title: "学城链接" });
}
```

---

## 8. 前端组件 — app/Dashboard.tsx

```tsx
"use client";

import {
  AlertTriangle, Archive, ArrowDown, ArrowRight, ArrowUp, Bell, CalendarDays, CheckCircle2, ChevronDown,
  ChevronLeft, ChevronRight, CircleDot, Clock3, Download, Inbox,
  LayoutDashboard, Link2, ListFilter, Loader2, MoreHorizontal, Paperclip,
  Plus, RefreshCw, SlidersHorizontal, Sparkles, Trash2, Upload, UserRound,
  X, Zap,
} from "lucide-react";
import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

type Attachment = { key: string; name: string; size: number; type: string; url: string };
type Issue = {
  id: number; type: "badcase" | "需求"; title: string; description: string;
  project: string; projectId: number; priority: "P0" | "P1" | "P2"; submitter: string;
  submitterId: number; submittedAt: string; assignees: string[]; assigneeIds: number[];
  ddl: string; status: "待分配" | "开发中" | "已完成"; progress: number;
  progressText: string; attachments: Attachment[]; updatedAt: string;
};
type Comment = { id: number; issueId: number; author: string; authorId: number; content: string; createdAt: string };
type Activity = { id: number; issueId: number; author: string; actorId: number; action: string; createdAt: string };
type View = "overview" | "issues" | "mine";

type UserOption = { id: number; displayName: string };
type ProjectOption = { id: number; name: string };
type CurrentUser = { id: number; accountId: string; displayName: string } | null;

const STATUSES: Issue["status"][] = ["待分配", "开发中", "已完成"];
const PRIORITIES: Issue["priority"][] = ["P0", "P1", "P2"];

function fmtDate(value?: string | null, withTime = false) {
  if (!value) return "未设置";
  const date = new Date(value.length === 10 ? `${value}T00:00:00+08:00` : value);
  return new Intl.DateTimeFormat("zh-CN", withTime
    ? { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }
    : { month: "2-digit", day: "2-digit" }).format(date).replace(/\//g, "-");
}

function isOverdue(issue: Issue) {
  if (!issue.ddl || issue.progress === 100) return false;
  return new Date(`${issue.ddl}T23:59:59+08:00`).getTime() < Date.now();
}

function statusFromProgress(progress: number): Issue["status"] {
  if (progress <= 0) return "待分配";
  if (progress >= 100) return "已完成";
  return "开发中";
}

function StatusPill({ status }: { status: Issue["status"] }) {
  return <span className={`status status-${status}`}>{status}</span>;
}

function PriorityPill({ priority }: { priority: Issue["priority"] }) {
  return <span className={`priority priority-${priority}`}>{priority}</span>;
}

function remainingLabel(issue: Issue) {
  if (!issue.ddl) return "未设置";
  if (issue.progress === 100) return "已完成";
  const [year, month, day] = issue.ddl.split("-").map(Number);
  const target = new Date(year, month - 1, day);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return "超时";
  if (days === 0) return "今天到期";
  return `剩余 ${days} 天`;
}

function DdlDisplay({ issue }: { issue: Issue }) {
  const label = remainingLabel(issue);
  return <span className={`ddl-display ${label === "超时" ? "is-timeout" : ""}`}>
    <b>{fmtDate(issue.ddl)}</b>
    {issue.ddl && <small>{label}</small>}
  </span>;
}

function PersonNames({ names, empty = "待分配" }: { names: string[]; empty?: string }) {
  const text = names.length ? names.join("、") : empty;
  return <span className="person-names" tabIndex={0}>
    <span className="person-name">{text}</span>
    <span className="person-hover-card" role="tooltip">{text}</span>
  </span>;
}

async function resolveLinkTitle(url: string) {
  try {
    const response = await fetch("/api/link-preview", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
    });
    if (response.ok) {
      const data = await response.json();
      if (data.title) return String(data.title);
    }
  } catch {}
  try { return new URL(url).hostname.includes("km.sankuai.com") ? "学城链接" : new URL(url).hostname; } catch { return "链接"; }
}

function AttachmentName({ file }: { file: Attachment }) {
  const [title, setTitle] = useState(file.name);
  useEffect(() => {
    if (file.type !== "link" || (file.name && file.name !== "学城链接")) return;
    let active = true;
    resolveLinkTitle(file.url).then((resolved) => active && setTitle(resolved));
    return () => { active = false; };
  }, [file.name, file.type, file.url]);
  return <b>{title}</b>;
}

function DatePicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const valueDate = value ? new Date(`${value}T00:00:00`) : new Date();
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(() => new Date(valueDate.getFullYear(), valueDate.getMonth(), 1));
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  useEffect(() => {
    if (value) {
      const date = new Date(`${value}T00:00:00`);
      setCursor(new Date(date.getFullYear(), date.getMonth(), 1));
    }
  }, [value]);
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const dayCount = new Date(year, month + 1, 0).getDate();
  const format = (day: number) => `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const today = new Date();
  const todayValue = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return <div className={`date-picker ${open ? "open" : ""}`} ref={rootRef}>
    <button type="button" className="date-picker-trigger" onClick={() => setOpen((current) => !current)}>
      <span className={value ? "" : "placeholder"}>{value || "选择日期"}</span><CalendarDays />
    </button>
    {open && <div className="date-picker-popover">
      <div className="calendar-head">
        <button type="button" onClick={() => setCursor(new Date(year, month - 1, 1))} aria-label="上个月"><ChevronLeft /></button>
        <strong>{year} 年 {month + 1} 月</strong>
        <button type="button" onClick={() => setCursor(new Date(year, month + 1, 1))} aria-label="下个月"><ChevronRight /></button>
      </div>
      <div className="calendar-week">{["日", "一", "二", "三", "四", "五", "六"].map((day) => <span key={day}>{day}</span>)}</div>
      <div className="calendar-days">
        {Array.from({ length: firstWeekday }).map((_, index) => <span key={`blank-${index}`} />)}
        {Array.from({ length: dayCount }, (_, index) => index + 1).map((day) => {
          const dayValue = format(day);
          return <button type="button" key={day} className={`${value === dayValue ? "selected" : ""} ${todayValue === dayValue ? "today" : ""}`} onClick={() => { onChange(dayValue); setOpen(false); }}>{day}</button>;
        })}
      </div>
      <div className="calendar-foot"><button type="button" onClick={() => { onChange(""); setOpen(false); }}>清除</button><button type="button" onClick={() => { onChange(todayValue); setOpen(false); }}>今天</button></div>
    </div>}
  </div>;
}

function Empty({ text }: { text: string }) {
  return <div className="empty"><Inbox size={28} /><strong>{text}</strong><span>调整筛选条件或新建一条记录</span></div>;
}

export default function Dashboard() {
  const [view, setView] = useState<View>("overview");
  const [issues, setIssues] = useState<Issue[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [selected, setSelected] = useState<Issue | null>(null);
  const [search, setSearch] = useState("");
  const [projects, setProjects] = useState<string[]>([]);
  const [priorities, setPriorities] = useState<string[]>([]);
  const [types, setTypes] = useState<string[]>([]);
  const [assignees, setAssignees] = useState<string[]>([]);
  const [proposers, setProposers] = useState<string[]>([]);
  const [projectOptions, setProjectOptions] = useState<ProjectOption[]>([]);
  const [userOptions, setUserOptions] = useState<UserOption[]>([]);
  const [currentUser, setCurrentUser] = useState<CurrentUser>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [asideWidth, setAsideWidth] = useState(200);
  const [toast, setToast] = useState("");
  const importRef = useRef<HTMLInputElement>(null);

  // Check authentication on mount
  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.authenticated) {
          setCurrentUser({ id: data.user.id, accountId: data.user.accountId, displayName: data.user.displayName });
        }
        setAuthChecked(true);
      })
      .catch(() => {
        if (active) setAuthChecked(true);
      });
    return () => { active = false; };
  }, []);

  const fetchData = useCallback(async (quiet = false) => {
    quiet ? setRefreshing(true) : setLoading(true);
    try {
      const [issuesRes, usersRes, projectsRes] = await Promise.all([
        fetch("/api/issues", { cache: "no-store" }),
        fetch("/api/users", { cache: "no-store" }),
        fetch("/api/projects", { cache: "no-store" }),
      ]);
      if (!issuesRes.ok) throw new Error();
      const data = await issuesRes.json();
      setIssues(data.issues);
      setComments(data.comments);
      setActivities(data.activities);
      setSelected((current) => current ? data.issues.find((item: Issue) => item.id === current.id) ?? null : null);
      if (usersRes.ok) {
        const usersData = await usersRes.json();
        setUserOptions(usersData.users || []);
      }
      if (projectsRes.ok) {
        const projectsData = await projectsRes.json();
        setProjectOptions(projectsData.projects || []);
      }
    } catch {
      setToast("数据加载失败，请稍后重试");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!authChecked || !currentUser) return;
    fetchData();
    const timer = window.setInterval(() => fetchData(true), 60_000);
    return () => window.clearInterval(timer);
  }, [fetchData, authChecked, currentUser]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const projectNames = useMemo(() => projectOptions.map((p) => p.name), [projectOptions]);
  const userNames = useMemo(() => userOptions.map((u) => u.displayName), [userOptions]);

  const filtered = useMemo(() => issues.filter((issue) => {
    const mine = view !== "mine" || (issue.assignees.includes(currentUser?.displayName || "") && issue.progress < 100);
    const query = `${issue.title}${issue.description}${issue.id}`.toLowerCase();
    return mine
      && (!search || query.includes(search.toLowerCase()))
      && (!projects.length || projects.includes(issue.project))
      && (!priorities.length || priorities.includes(issue.priority))
      && (!types.length || types.includes(issue.type))
      && (!assignees.length || issue.assignees.some((name) => assignees.includes(name)))
      && (!proposers.length || proposers.includes(issue.submitter));
  }), [issues, view, search, projects, priorities, types, assignees, proposers, currentUser]);

  const active = issues.filter((i) => i.progress < 100);
  const overdue = issues.filter(isOverdue);
  const resolved = issues.filter((i) => i.progress === 100);
  const resolvedRate = issues.length ? Math.round(resolved.length / issues.length * 100) : 0;
  const resetFilters = () => {
    setSearch(""); setProjects([]);
    setPriorities([]); setTypes([]); setAssignees([]); setProposers([]);
  };

  const addProject = useCallback(async (name: string) => {
    const projectName = name.trim();
    if (!projectName) return;
    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: projectName, createdBy: currentUser?.accountId || "system" }),
      });
      if (response.ok) {
        const data = await response.json();
        if (data.project) setProjectOptions((current) => [...current, data.project]);
      } else if (response.status === 409) {
        setToast("项目名称已存在");
      }
    } catch {
      setToast("创建项目失败");
    }
  }, [currentUser]);

  const removeProject = useCallback(async (name: string) => {
    const project = projectOptions.find((p) => p.name === name);
    if (!project) return;
    try {
      await fetch("/api/projects", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: project.id }),
      });
      setProjectOptions((current) => current.filter((p) => p.name !== name));
    } catch {
      setToast("删除项目失败");
    }
  }, [projectOptions]);

  const startResize = useCallback((event: React.MouseEvent) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = asideWidth;
    const move = (moveEvent: MouseEvent) => setAsideWidth(Math.min(320, Math.max(200, startWidth + moveEvent.clientX - startX)));
    const stop = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", stop);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", stop);
  }, [asideWidth]);

  async function exportExcel() {
    const XLSX = await import("xlsx");
    const rows = filtered.map((i) => ({
      ID: i.id, 类型: i.type, 标题: i.title, 详细描述: i.description, 所属项目: i.project,
      优先级: i.priority, 提出人: i.submitter, 提交时间: i.submittedAt, 承接人: i.assignees.join("、"),
      DDL: i.ddl || "", 状态: i.status, "当前进度(%)": i.progress, 进度说明: i.progressText,
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet["!cols"] = [{ wch: 8 }, { wch: 10 }, { wch: 34 }, { wch: 56 }, { wch: 20 }, { wch: 10 }, { wch: 12 }, { wch: 22 }, { wch: 20 }, { wch: 14 }, { wch: 12 }, { wch: 14 }, { wch: 36 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Badcase与需求台账");
    XLSX.writeFile(book, `小闪3.0_Badcase需求台账_${new Date().toISOString().slice(0, 10)}.xlsx`);
    setToast(`已导出 ${rows.length} 条记录`);
  }

  async function importExcel(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const XLSX = await import("xlsx");
      const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[book.SheetNames[0]]);
      let imported = 0;
      for (const row of rows) {
        const title = String(row["标题"] || row.title || "").trim();
        if (!title) continue;
        const projectName = String(row["所属项目"] || row["项目"] || row.project || "通用");
        const projectId = projectOptions.find((p) => p.name === projectName)?.id || projectOptions[0]?.id || 0;
        const assigneeNames = String(row["承接人"] || row.assignees || "").split(/[、,，;/]/).map((v) => v.trim()).filter(Boolean);
        const assigneeIds = assigneeNames.map((n) => userOptions.find((u) => u.displayName === n)?.id).filter((id): id is number => !!id);
        const payload = {
          title,
          type: String(row["类型"] || row.type || "badcase").toLowerCase() === "需求" ? "需求" : "badcase",
          description: String(row["详细描述"] || row["描述"] || row.description || "历史记录导入"),
          projectId,
          priority: PRIORITIES.includes(String(row["优先级"] || row.priority || "P2") as Issue["priority"]) ? String(row["优先级"] || row.priority) : "P2",
          assigneeIds,
          ddl: row["DDL"] ? String(row["DDL"]).slice(0, 10) : "",
          progress: Number(row["当前进度(%)"] || row["进度"] || 0),
          progressText: String(row["进度说明"] || row["备注"] || ""),
          submitterId: currentUser?.id,
          submitter: currentUser?.displayName,
        };
        if (!payload.ddl) continue;
        const response = await fetch("/api/issues", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
        if (response.ok) imported++;
      }
      await fetchData(true);
      setToast(`成功导入 ${imported} 条记录`);
    } catch {
      setToast("导入失败，请检查 Excel 表头与内容");
    } finally {
      event.target.value = "";
    }
  }

  const navItems = [
    { id: "overview" as View, label: "全局看板", icon: "/workbench-icons/grid.svg" },
    { id: "issues" as View, label: "全部记录", icon: "/workbench-icons/scheduled.svg", count: issues.length },
    { id: "mine" as View, label: "我的待办", icon: "/workbench-icons/pin.svg", count: active.filter((i) => i.assignees.includes(currentUser?.displayName || "")).length },
  ];

  // Show loading while checking auth
  if (!authChecked) {
    return <div className="app-shell"><div className="main"><div className="loading-state"><Loader2 className="spin" /><span>正在验证身份…</span></div></div></div>;
  }

  // Redirect to login if not authenticated
  if (!currentUser) {
    const currentUrl = typeof window !== "undefined" ? window.location.href : "";
    const loginUrl = `https://ssosv.sankuai.com/sson/login?service=${encodeURIComponent(currentUrl)}`;
    if (typeof window !== "undefined") {
      // Auto-redirect after showing message briefly
      setTimeout(() => { window.location.href = loginUrl; }, 1500);
    }
    return <div className="app-shell"><div className="main"><div className="loading-state" style={{ flexDirection: "column", gap: 12 }}>
      <Loader2 className="spin" size={32} />
      <span>未登录，正在跳转到美团 SSO 登录页…</span>
      <a href={loginUrl} style={{ color: "#2563eb", fontSize: 14 }}>如果没有自动跳转，请点击这里</a>
    </div></div></div>;
  }

  return (
    <div className="app-shell">
      <aside className="sidebar" style={{ width: asideWidth }}>
        <div className="brand">
          <strong>小闪工作台</strong>
        </div>
        <nav className="side-nav" aria-label="主导航">
          {navItems.map((item) => <button key={item.id} className={view === item.id ? "active" : ""} onClick={() => setView(item.id)}>
            <img src={item.icon} alt="" /><span>{item.label}</span>{item.count !== undefined && <em>{item.count}</em>}
          </button>)}
        </nav>
        <div className="side-summary">
          <div><span>本周解决</span><strong>{resolved.length}</strong></div>
          <div className="mini-progress"><i style={{ width: `${resolvedRate}%` }} /></div>
          <small>整体完成率 {resolvedRate}%</small>
        </div>
        <div className="user-card"><div><strong>{currentUser.displayName}</strong><span>当前使用者</span></div><MoreHorizontal size={18} /></div>
      </aside>
      <div className="aside-divider" onMouseDown={startResize} />

      <main className="main">
        <header className="topbar">
          <div className="top-actions">
            <button className="icon-btn" onClick={() => fetchData(true)} aria-label="刷新"><RefreshCw size={18} className={refreshing ? "spin" : ""} /></button>
            <button className="icon-btn notification" aria-label="通知"><Bell size={18} /><i /></button>
            <span className="sync-state"><i /> 60 秒