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
            <span className="sync-state"><i /> 60 秒自动刷新</span>
          </div>
        </header>

        <div className="content">
          <div className="page-heading">
            <div>
              <h1>{view === "overview" ? "项目总览" : view === "mine" ? "我的待办" : "Badcase & 需求台账"}</h1>
              <p>{view === "overview" ? "掌握风险、进度与团队负载，让每一项问题都有明确去向。" : view === "mine" ? `聚焦分配给 ${currentUser.displayName} 的未完成事项。` : "统一收集、分配、跟踪多项目中的问题与需求。"}</p>
            </div>
            <div className="heading-actions">
              <button className="secondary" onClick={() => importRef.current?.click()}><Upload size={16} />导入</button>
              <button className="secondary" onClick={exportExcel}><Download size={16} />导出 Excel</button>
            </div>
          </div>
          <input ref={importRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={importExcel} />

          {loading ? <LoadingState /> : view === "overview" ? (
            <Overview issues={issues} activities={activities} onOpen={(issue) => setSelected(issue)} onViewAll={() => setView("issues")} />
          ) : (
            <IssueRegistry
              issues={filtered} total={issues.length} search={search} setSearch={setSearch}
              projectOptions={projectNames} projects={projects} setProjects={setProjects}
              priorities={priorities} setPriorities={setPriorities} types={types} setTypes={setTypes}
              peopleOptions={userNames} assignees={assignees} setAssignees={setAssignees}
              proposers={proposers} setProposers={setProposers} reset={resetFilters}
              currentUser={currentUser}
              onOpen={setSelected} onNew={() => setNewOpen(true)}
              onProgressUpdated={async () => { await fetchData(true); }}
              onDeleted={async (count) => { setSelected(null); await fetchData(true); setToast(`已删除 ${count} 条记录`); }}
            />
          )}
        </div>
      </main>

      {newOpen && <NewIssueModal currentUser={currentUser} people={userOptions} projects={projectOptions} onAddProject={addProject} onRemoveProject={removeProject} onClose={() => setNewOpen(false)} onCreated={async () => { setNewOpen(false); await fetchData(true); setToast("记录创建成功"); }} />}
      {selected && <DetailDrawer currentUser={currentUser} people={userOptions} projects={projectOptions} issue={selected} comments={comments.filter((c) => c.issueId === selected.id)} onClose={() => setSelected(null)} onUpdated={async () => { await fetchData(true); setToast("更新已保存"); }} />}
      {toast && <div className="toast"><CheckCircle2 size={18} />{toast}</div>}
    </div>
  );
}

function LoadingState() {
  return <div className="loading-state"><Loader2 className="spin" /><span>正在同步项目数据…</span></div>;
}

function Overview({ issues, activities, onOpen, onViewAll }: { issues: Issue[]; activities: Activity[]; onOpen: (issue: Issue) => void; onViewAll: () => void }) {
  const [activityPerson, setActivityPerson] = useState("");
  const active = issues.filter((i) => i.progress < 100);
  const overdue = issues.filter(isOverdue);
  const p0 = active.filter((i) => i.priority === "P0");
  const resolved = issues.filter((i) => i.progress === 100);
  const rate = issues.length ? Math.round(resolved.length / issues.length * 100) : 0;
  const projectData = [...new Set(issues.map((issue) => issue.project))].map((name) => ({ name: name.replace("小闪3.0-", ""), count: issues.filter((i) => i.project === name).length })).filter((v) => v.count);
  const maxProject = Math.max(...projectData.map((v) => v.count), 1);
  const statusData = STATUSES.map((name) => ({ name, count: issues.filter((i) => i.status === name).length }));
  const workload = [...new Set(active.flatMap((issue) => issue.assignees))].map((name) => ({ name, count: active.filter((i) => i.assignees.includes(name)).length }))
    .filter((v) => v.count).sort((a, b) => b.count - a.count).slice(0, 5);
  const maxLoad = Math.max(...workload.map((v) => v.count), 1);
  const focus = [...active].sort((a, b) => Number(isOverdue(b)) - Number(isOverdue(a)) || PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority)).slice(0, 5);
  const activityPeople = [...new Set(activities.map((item) => item.author))].sort((a, b) => a.localeCompare(b, "zh-CN"));
  const visibleActivities = activities
    .filter((item) => !activityPerson || item.author === activityPerson)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    .slice(-100).reverse();

  return <>
    <section className="metric-grid">
      <Metric label="进行中事项" value={active.length} note={`共 ${issues.length} 条记录`} icon={<CircleDot />} tone="blue" />
      <Metric label="逾期未完成" value={overdue.length} note={overdue.length ? "需要优先跟进" : "当前无逾期"} icon={<AlertTriangle />} tone="orange" />
      <Metric label="P0 事项" value={p0.length} note={p0.length ? "需要优先跟进" : "暂无 P0 事项"} icon={<Zap />} tone="red" />
      <Metric label="整体完成率" value={`${rate}%`} note={`进度 100% 共 ${resolved.length} 项`} icon={<CheckCircle2 />} tone="green" />
    </section>

    <section className="dashboard-grid">
      <div className="panel project-panel">
        <PanelTitle title="项目分布" subtitle="各项目记录数量" action="查看全部" onAction={onViewAll} />
        <div className="bar-chart">
          {projectData.map((item) => <div className="bar-item" key={item.name}>
            <div className="bar-track"><i style={{ height: `${Math.max(18, item.count / maxProject * 100)}%` }}><span>{item.count}</span></i></div>
            <b>{item.name}</b>
          </div>)}
        </div>
      </div>
      <div className="panel status-panel">
        <PanelTitle title="状态概览" subtitle="当前流转状态" />
        <div className="status-chart">
          <div className="donut" style={{ "--a": `${statusData[0].count / Math.max(issues.length, 1) * 360}deg`, "--b": `${(statusData[0].count + statusData[1].count) / Math.max(issues.length, 1) * 360}deg`, "--c": `${(statusData[0].count + statusData[1].count + statusData[2].count) / Math.max(issues.length, 1) * 360}deg` } as React.CSSProperties}><strong>{issues.length}</strong><span>全部记录</span></div>
          <div className="legend">{statusData.map((s, index) => <div key={s.name}><i className={`legend-${index}`} /><span>{s.name}</span></div>)}</div>
        </div>
      </div>
      <div className="panel workload-panel">
        <PanelTitle title="承接人负载" subtitle="未完成事项数量" />
        <div className="workload-list">{workload.map((person, index) => <div key={person.name}>
          <span className="rank">{index + 1}</span><b>{person.name}</b>
          <div className="load-track"><i style={{ width: `${person.count / maxLoad * 100}%` }} /></div><strong>{person.count}</strong>
        </div>)}</div>
      </div>
    </section>

    <section className="lower-grid">
      <div className="panel focus-panel">
        <PanelTitle title="重点关注" subtitle="按风险与优先级排序" action="进入台账" onAction={onViewAll} />
        <div className="focus-table">
          <div className="table-head"><span>事项</span><span>承接人</span><span>DDL</span><span>状态</span></div>
          {focus.map((issue) => <button key={issue.id} onClick={() => onOpen(issue)}>
            <span className="focus-title"><PriorityPill priority={issue.priority} /><span><b>{issue.title}</b><small>#{String(issue.id).padStart(4, "0")} · {issue.project}</small></span></span>
            <PersonNames names={issue.assignees} />
            <DdlDisplay issue={issue} />
            <StatusPill status={issue.status} />
          </button>)}
        </div>
      </div>
      <div className="panel activity-panel">
        <div className="activity-panel-head"><PanelTitle title="最近动态" subtitle={`团队协作记录 · ${visibleActivities.length} 条`} />
          <select value={activityPerson} onChange={(event) => setActivityPerson(event.target.value)} aria-label="按人员筛选动态">
            <option value="">全部人员</option>{activityPeople.map((person) => <option key={person}>{person}</option>)}
          </select>
        </div>
        <div className="activity-list">{visibleActivities.map((item) => {
          const issue = issues.find((i) => i.id === item.issueId);
          return <div key={item.id}><span><b>{item.author}</b> {item.action}<small>{issue?.title || `记录 #${item.issueId}`} · {fmtDate(item.createdAt, true)}</small></span></div>;
        })}{!visibleActivities.length && <div className="subtle-empty">暂无匹配的协作动态</div>}</div>
      </div>
    </section>
  </>;
}

function Metric({ label, value, note, icon, tone }: { label: string; value: string | number; note: string; icon: React.ReactNode; tone: string }) {
  return <div className={`metric metric-${tone}`}><div><span>{label}</span><strong>{value}</strong><small>{note}</small></div><i>{icon}</i></div>;
}

function PanelTitle({ title, subtitle, action, onAction }: { title: string; subtitle: string; action?: string; onAction?: () => void }) {
  return <div className="panel-title"><div><h2>{title}</h2><span>{subtitle}</span></div>{action && <button onClick={onAction}>{action}<ChevronRight size={15} /></button>}</div>;
}

function IssueRegistry(props: {
  issues: Issue[]; total: number; search: string; setSearch: (v: string) => void;
  projectOptions: string[];
  projects: string[]; setProjects: (v: string[]) => void;
  priorities: string[]; setPriorities: (v: string[]) => void; types: string[]; setTypes: (v: string[]) => void;
  peopleOptions: string[]; assignees: string[]; setAssignees: (v: string[]) => void;
  proposers: string[]; setProposers: (v: string[]) => void; reset: () => void;
  currentUser: { id: number; accountId: string; displayName: string };
  onOpen: (i: Issue) => void; onNew: () => void; onProgressUpdated: () => Promise<void>; onDeleted: (count: number) => Promise<void>;
}) {
  const [mode, setMode] = useState<"list" | "board">("list");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const hasFilter = !!props.search || [props.projects, props.priorities, props.types, props.assignees, props.proposers].some((values) => values.length > 0);
  const allSelected = props.issues.length > 0 && props.issues.every((issue) => selectedIds.includes(issue.id));
  useEffect(() => {
    const visibleIds = new Set(props.issues.map((issue) => issue.id));
    setSelectedIds((current) => current.filter((id) => visibleIds.has(id)));
  }, [props.issues]);
  const toggleOne = (id: number) => setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const toggleAll = () => setSelectedIds(allSelected ? [] : props.issues.map((issue) => issue.id));
  async function deleteOne(issue: Issue) {
    if (!window.confirm(`确认删除「${issue.title}」吗？删除后无法恢复。`)) return;
    const response = await fetch(`/api/issues/${issue.id}`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ actorId: props.currentUser.id }) });
    if (response.ok) {
      setSelectedIds((current) => current.filter((id) => id !== issue.id));
      await props.onDeleted(1);
    }
  }
  async function deleteSelected() {
    if (!selectedIds.length || !window.confirm(`确认删除已选择的 ${selectedIds.length} 条记录吗？删除后无法恢复。`)) return;
    const response = await fetch("/api/issues", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: selectedIds, actorId: props.currentUser.id }) });
    if (response.ok) {
      const count = selectedIds.length;
      setSelectedIds([]);
      await props.onDeleted(count);
    }
  }
  return <div className="registry">
    <div className="filter-panel">
      <div className="filter-row">
        <label className="list-search"><img src="/workbench-icons/search.svg" alt="" /><input value={props.search} onChange={(e) => props.setSearch(e.target.value)} placeholder="搜索记录…" /></label>
        <MultiSelectFilter icon={<Archive />} label="项目" values={props.projects} onChange={props.setProjects} options={props.projectOptions} />
        <MultiSelectFilter icon={<SlidersHorizontal />} label="类型" values={props.types} onChange={props.setTypes} options={["badcase", "需求"]} />
        <MultiSelectFilter icon={<AlertTriangle />} label="优先级" values={props.priorities} onChange={props.setPriorities} options={PRIORITIES} />
        <MultiSelectFilter icon={<UserRound />} label="提出人" values={props.proposers} onChange={props.setProposers} options={props.peopleOptions} />
        <MultiSelectFilter icon={<UserRound />} label="承接人" values={props.assignees} onChange={props.setAssignees} options={props.peopleOptions} />
        {hasFilter && <button className="reset" onClick={props.reset}><X size={15} />清空</button>}
      </div>
      <div className="list-toolbar">
        <div className="toolbar-summary">
          <span>共 <b>{props.issues.length}</b> 条结果 {props.issues.length !== props.total && `· 已从 ${props.total} 条中筛选`}</span>
          {mode === "list" && props.issues.length > 0 && <button className="select-all-action" onClick={toggleAll}><FilterCheckBox checked={allSelected} />{allSelected ? "取消全选" : "全选"}</button>}
          {!!selectedIds.length && <span className="selected-count">已选 {selectedIds.length} 条</span>}
        </div>
        <div className="list-tools">
          {!!selectedIds.length && <button className="danger-button" onClick={deleteSelected}><Trash2 size={15} />批量删除</button>}
          <button className="primary toolbar-new" onClick={props.onNew}><Plus size={15} />新建记录</button>
          <div className="mode-switch"><button className={mode === "list" ? "active" : ""} onClick={() => setMode("list")}><ListFilter size={15} />列表</button><button className={mode === "board" ? "active" : ""} onClick={() => setMode("board")}><LayoutDashboard size={15} />看板</button></div>
        </div>
      </div>
    </div>
    {mode === "list" ? <IssueTable currentUser={props.currentUser} issues={props.issues} selectedIds={selectedIds} allSelected={allSelected} onToggle={toggleOne} onToggleAll={toggleAll} onDelete={deleteOne} onOpen={props.onOpen} onNew={props.onNew} onProgressUpdated={props.onProgressUpdated} /> : <Kanban issues={props.issues} onOpen={props.onOpen} />}
  </div>;
}

function MultiSelectFilter({ icon, label, values, onChange, options }: {
  icon: React.ReactNode; label: string; values: string[]; onChange: (values: string[]) => void; options: readonly string[];
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);
  const toggle = (value: string) => onChange(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  const display = values.length === 0 ? `全部${label}` : values.length === 1 ? values[0] : label;
  return <div ref={rootRef} className={`multi-filter ${open ? "open" : ""}`}>
    <button type="button" className="filter-trigger" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
      {icon}<span>{display}</span>{values.length > 0 && <em>{values.length}</em>}<ChevronDown size={14} />
    </button>
    {open && <div className="multi-menu">
      <button type="button" className={!values.length ? "selected" : ""} onClick={() => onChange([])}>
        <FilterCheckBox checked={!values.length} /><span>全部{label}</span>
      </button>
      {options.map((value) => <button type="button" key={value} className={values.includes(value) ? "selected" : ""} onClick={() => toggle(value)}>
        <FilterCheckBox checked={values.includes(value)} /><span>{value}</span>
      </button>)}
    </div>}
  </div>;
}

function FilterCheckBox({ checked }: { checked: boolean }) {
  return <span className={`filter-checkbox ${checked ? "checked" : ""}`} aria-hidden="true">
    {checked && <svg viewBox="0 0 16 16"><path d="M3.5 8.2 6.5 11l6-6" /></svg>}
  </span>;
}

function InlineProgressEditor({ currentUser, issue, onSaved }: { currentUser: { id: number; accountId: string; displayName: string }; issue: Issue; onSaved: () => Promise<void> }) {
  const [value, setValue] = useState(issue.progress);
  const [saving, setSaving] = useState(false);
  const savedValue = useRef(issue.progress);
  useEffect(() => {
    setValue(issue.progress);
    savedValue.current = issue.progress;
  }, [issue.progress]);
  async function commit() {
    if (saving || value === savedValue.current) return;
    setSaving(true);
    const response = await fetch(`/api/issues/${issue.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ progress: value, actorId: currentUser.id }),
    });
    if (response.ok) {
      savedValue.current = value;
      await onSaved();
    } else {
      setValue(savedValue.current);
    }
    setSaving(false);
  }
  return <span className={`issue-inline-progress editable ${saving ? "saving" : ""}`} onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
    <input aria-label={`调整 ${issue.title} 的进度`} type="range" min="0" max="100" step="5" value={value} onChange={(event) => setValue(Number(event.target.value))} onPointerUp={commit} onKeyUp={(event) => ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) && commit()} onBlur={commit} style={{ "--progress": `${value}%` } as React.CSSProperties} />
    <em>{value}%</em>
  </span>;
}

type SortKey = "title" | "project" | "type" | "priority" | "submitter" | "assignees" | "ddl" | "progress";

function SortHeader({ label, column, sortKey, direction, onSort }: {
  label: string; column: SortKey; sortKey: SortKey; direction: "asc" | "desc";
  onSort: (key: SortKey, direction: "asc" | "desc") => void;
}) {
  const active = sortKey === column;
  return <span className={`sort-header ${active ? "active" : ""}`}>
    <span>{label}</span>
    <span className="sort-actions">
      <button type="button" className={active && direction === "asc" ? "active" : ""} onClick={() => onSort(column, "asc")} aria-label={`${label}正序排列`} title="正序排列">
        <ArrowUp />
      </button>
      <button type="button" className={active && direction === "desc" ? "active" : ""} onClick={() => onSort(column, "desc")} aria-label={`${label}倒序排列`} title="倒序排列">
        <ArrowDown />
      </button>
    </span>
  </span>;
}

function IssueTable({ currentUser, issues, selectedIds, allSelected, onToggle, onToggleAll, onDelete, onOpen, onNew, onProgressUpdated }: {
  currentUser: { id: number; accountId: string; displayName: string }; issues: Issue[]; selectedIds: number[]; allSelected: boolean;
  onToggle: (id: number) => void; onToggleAll: () => void; onDelete: (issue: Issue) => void;
  onOpen: (i: Issue) => void; onNew: () => void; onProgressUpdated: () => Promise<void>;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("title");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const sortBy = (key: SortKey, direction: "asc" | "desc") => {
    setSortKey(key);
    setSortDirection(direction);
  };
  const sortedIssues = useMemo(() => [...issues].sort((left, right) => {
    const value = (issue: Issue) => {
      if (sortKey === "assignees") return issue.assignees.join("、");
      if (sortKey === "ddl") return issue.ddl || "";
      if (sortKey === "progress") return issue.progress;
      return issue[sortKey];
    };
    const a = value(left);
    const b = value(right);
    const result = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "zh-CN", { numeric: true });
    return sortDirection === "asc" ? result : -result;
  }), [issues, sortDirection, sortKey]);
  if (!issues.length) return <div className="panel"><Empty text="没有匹配的记录" /></div>;
  return <div className="panel issue-table">
    <div className="issue-head">
      <button className="row-select" onClick={onToggleAll} aria-label={allSelected ? "取消全选" : "全选"}><FilterCheckBox checked={allSelected} /></button>
      <SortHeader label="事项" column="title" sortKey={sortKey} direction={sortDirection} onSort={sortBy} />
      <SortHeader label="项目" column="project" sortKey={sortKey} direction={sortDirection} onSort={sortBy} />
      <SortHeader label="类型" column="type" sortKey={sortKey} direction={sortDirection} onSort={sortBy} />
      <SortHeader label="优先级" column="priority" sortKey={sortKey} direction={sortDirection} onSort={sortBy} />
      <SortHeader label="提出人" column="submitter" sortKey={sortKey} direction={sortDirection} onSort={sortBy} />
      <SortHeader label="承接人" column="assignees" sortKey={sortKey} direction={sortDirection} onSort={sortBy} />
      <SortHeader label="DDL" column="ddl" sortKey={sortKey} direction={sortDirection} onSort={sortBy} />
      <SortHeader label="进度" column="progress" sortKey={sortKey} direction={sortDirection} onSort={sortBy} />
      <span>操作</span>
    </div>
    {sortedIssues.map((issue) => <div className={`issue-row ${selectedIds.includes(issue.id) ? "selected" : ""}`} key={issue.id} role="button" tabIndex={0} onClick={() => onOpen(issue)} onKeyDown={(event) => event.key === "Enter" && onOpen(issue)}>
      <button className="row-select" onClick={(event) => { event.stopPropagation(); onToggle(issue.id); }} aria-label={selectedIds.includes(issue.id) ? `取消选择 ${issue.title}` : `选择 ${issue.title}`}><FilterCheckBox checked={selectedIds.includes(issue.id)} /></button>
      <span className="issue-main"><span className="type-mark" aria-hidden="true" style={{ width: 2, height: 10, display: "block", flex: "none", borderRadius: 1, backgroundColor: issue.type === "badcase" ? "var(--danger)" : "var(--demand)" }} /><span><b>{issue.title}</b></span></span>
      <span className="project-name">{issue.project.replace("小闪3.0-", "")}</span>
      <span className={`tiny-type type-${issue.type}`}>{issue.type}</span>
      <PriorityPill priority={issue.priority} />
      <PersonNames names={[issue.submitter]} />
      <PersonNames names={issue.assignees} />
      <DdlDisplay issue={issue} />
      <span className="progress-cell"><InlineProgressEditor currentUser={currentUser} issue={issue} onSaved={onProgressUpdated} /><StatusPill status={issue.status} /></span>
      <button className="row-delete" onClick={(event) => { event.stopPropagation(); onDelete(issue); }} aria-label={`删除 ${issue.title}`} title="删除"><Trash2 size={15} /></button>
    </div>)}
    <button className="add-row" onClick={onNew}><Plus size={16} />添加一条新记录</button>
  </div>;
}

function Kanban({ issues, onOpen }: { issues: Issue[]; onOpen: (i: Issue) => void }) {
  return <div className="kanban">{STATUSES.map((status) => {
    const list = issues.filter((i) => i.status === status);
    return <section key={status}><div className="kanban-head"><StatusPill status={status} /><b>{list.length}</b></div>
      <div className="kanban-list">{list.map((issue) => <button key={issue.id} onClick={() => onOpen(issue)}>
        <div><PriorityPill priority={issue.priority} /><span className={`tiny-type type-${issue.type}`}>{issue.type}</span></div>
        <h3>{issue.title}</h3><p>{issue.project}</p>
        <div className="kanban-meta"><PersonNames names={issue.assignees} /><DdlDisplay issue={issue} /></div>
        <div className="card-progress"><i style={{ width: `${issue.progress}%` }} /></div>
      </button>)}{!list.length && <div className="kanban-empty">暂无记录</div>}</div>
    </section>;
  })}</div>;
}

function NewIssueModal({ currentUser, people, projects, onAddProject, onRemoveProject, onClose, onCreated }: {
  currentUser: { id: number; accountId: string; displayName: string }; people: UserOption[]; projects: ProjectOption[]; onAddProject: (name: string) => void; onRemoveProject: (name: string) => void; onClose: () => void; onCreated: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [resolvingLink, setResolvingLink] = useState(false);
  const [addingProject, setAddingProject] = useState(false);
  const [newProject, setNewProject] = useState("");
  const [form, setForm] = useState({ title: "", type: "badcase", projectId: projects[0]?.id || 0, priority: "P1", description: "", assigneeIds: [currentUser.id], ddl: "" });
  const set = (key: string, value: unknown) => setForm((old) => ({ ...old, [key]: value }));
  const confirmProject = () => {
    const name = newProject.trim();
    if (!name) return;
    onAddProject(name);
    setNewProject("");
    setAddingProject(false);
  };
  const deleteProject = (name: string) => {
    if (projects.length <= 1) return;
    onRemoveProject(name);
    const current = projects.find((p) => p.name === name);
    if (form.projectId === current?.id) set("projectId", projects.find((p) => p.name !== name)?.id || 0);
  };
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const selected = [...(event.target.files || [])];
    setUploading(true);
    for (const file of selected) {
      const body = new FormData(); body.append("file", file);
      const response = await fetch("/api/attachments", { method: "POST", body });
      if (response.ok) { const data = await response.json(); setFiles((old) => [...old, data.attachment]); }
    }
    setUploading(false);
  }
  async function addLink() {
    const url = linkUrl.trim();
    if (!/^https?:\/\//i.test(url)) return;
    setResolvingLink(true);
    const name = await resolveLinkTitle(url);
    setFiles((old) => [...old, { key: `link-${Date.now()}`, name, size: 0, type: "link", url }]);
    setLinkUrl("");
    setResolvingLink(false);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!form.ddl || !form.projectId) return;
    setSaving(true);
    const response = await fetch("/api/issues", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...form, attachments: files, submitterId: currentUser.id }) });
    setSaving(false); if (response.ok) onCreated();
  }
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <form className="modal" onSubmit={submit}>
      <div className="modal-head"><div><span className="modal-icon"><Plus /></span><div><h2>新建记录</h2><p>记录一个 Badcase 或需求，并明确后续承接。</p></div></div><button type="button" onClick={onClose}><X /></button></div>
      <div className="form-body">
        <div className="type-toggle"><button type="button" className={form.type === "badcase" ? "active badcase" : ""} onClick={() => set("type", "badcase")}><AlertTriangle />Badcase<span>问题与异常</span></button><button type="button" className={form.type === "需求" ? "active demand" : ""} onClick={() => set("type", "需求")}><Sparkles />需求<span>功能与优化</span></button></div>
        <label className="field full"><span>标题 <b>*</b></span><input required autoFocus value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="用一句话描述问题或需求" /></label>
        <div className="field full description-field">
          <span>详细描述 <small>选填</small></span>
          <textarea value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="请说明复现步骤、预期结果与实际结果，或补充需求背景…" rows={5} />
          <div className="description-support">
            <label className="upload-zone description-upload"><input type="file" multiple onChange={upload} /><Upload /><span><b>{uploading ? "正在上传…" : "上传截图或日志"}</b><small>支持图片、文档、压缩包，单个文件不超过 10MB</small></span></label>
            <div className="attachment-link-row"><Link2 size={16} /><input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} onKeyDown={(event) => event.key === "Enter" && (event.preventDefault(), addLink())} placeholder="粘贴学城链接，如 https://km.sankuai.com/..." /><button type="button" onClick={addLink} disabled={resolvingLink || !/^https?:\/\//i.test(linkUrl.trim())}>{resolvingLink ? "解析中…" : "添加链接"}</button></div>
            {!!files.length && <div className="file-list">{files.map((f) => <span key={f.key}>{f.type === "link" ? <Link2 size={14} /> : <Paperclip size={14} />}{f.name}<button type="button" onClick={() => setFiles(files.filter((x) => x.key !== f.key))}><X size={13} /></button></span>)}</div>}
          </div>
        </div>
        <label className="field full proposer-field"><span>提出人</span><input value={currentUser.displayName} disabled /></label>
        <div className="form-grid">
          <div className="field project-field">
            <span>所属项目 <b>*</b><button type="button" onClick={() => setAddingProject((value) => !value)}><Plus size={13} />新增项目</button></span>
            <select value={form.projectId} onChange={(e) => set("projectId", Number(e.target.value))}>{projects.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
            {addingProject && <div className="add-project-row">
              <input autoFocus value={newProject} onChange={(e) => setNewProject(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), confirmProject())} placeholder="输入项目名称" />
              <button type="button" onClick={confirmProject} disabled={!newProject.trim()}>添加</button>
              <button type="button" onClick={() => { setAddingProject(false); setNewProject(""); }}>取消</button>
            </div>}
            {addingProject && <div className="project-manage-list">{projects.map((p) => <div key={p.id}><span>{p.name}</span><button type="button" disabled={projects.length <= 1} onClick={() => deleteProject(p.name)} aria-label={`删除项目 ${p.name}`}><Trash2 /></button></div>)}</div>}
          </div>
          <label className="field"><span>优先级 <b>*</b></span><select value={form.priority} onChange={(e) => set("priority", e.target.value)}>{PRIORITIES.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
          <label className="field"><span>承接人</span><select value="" onChange={(e) => { const id = Number(e.target.value); if (id && !form.assigneeIds.includes(id)) set("assigneeIds", [...form.assigneeIds, id]); }}><option value="">选择承接人</option>{people.map((v) => <option key={v.id} value={v.id}>{v.displayName}</option>)}</select><div className="selected-people">{form.assigneeIds.map((id) => { const person = people.find((p) => p.id === id); return person ? <button type="button" key={id} onClick={() => set("assigneeIds", form.assigneeIds.filter((a) => a !== id))}>{person.displayName}<X size={12} /></button> : null; })}</div></label>
          <div className="field"><span>期望完成时间（DDL） <b>*</b></span><DatePicker value={form.ddl} onChange={(value) => set("ddl", value)} /></div>
        </div>
      </div>
      <div className="modal-foot"><span><span className="shortcut-key">⌘</span><span className="shortcut-key">↵</span> 快速提交</span><div><button type="button" className="secondary" onClick={onClose}>取消</button><button className="primary" disabled={saving || !form.ddl || !form.projectId} title={!form.ddl ? "请先设置 DDL" : undefined}>{saving && <Loader2 className="spin" />}创建记录<ArrowRight /></button></div></div>
    </form>
  </div>;
}

function DetailDrawer({ currentUser, people, projects, issue, comments, onClose, onUpdated }: {
  currentUser: { id: number; accountId: string; displayName: string }; people: UserOption[]; projects: ProjectOption[]; issue: Issue; comments: Comment[]; onClose: () => void; onUpdated: () => void;
}) {
  const [title, setTitle] = useState(issue.title);
  const [description, setDescription] = useState(issue.description);
  const [type, setType] = useState<Issue["type"]>(issue.type);
  const [projectId, setProjectId] = useState(issue.projectId);
  const [priority, setPriority] = useState<Issue["priority"]>(issue.priority);
  const [ddl, setDdl] = useState(issue.ddl || "");
  const [progressText, setProgressText] = useState(issue.progressText);
  const [assigneeIds, setAssigneeIds] = useState<number[]>(issue.assigneeIds);
  const [attachments, setAttachments] = useState(issue.attachments);
  const [linkUrl, setLinkUrl] = useState("");
  const [resolvingLink, setResolvingLink] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  async function uploadAttachment(event: ChangeEvent<HTMLInputElement>) {
    setUploading(true);
    for (const file of [...(event.target.files || [])]) {
      const body = new FormData(); body.append("file", file);
      const response = await fetch("/api/attachments", { method: "POST", body });
      if (response.ok) {
        const data = await response.json();
        setAttachments((old) => [...old, data.attachment]);
      }
    }
    event.target.value = "";
    setUploading(false);
  }
  async function addAttachmentLink() {
    const url = linkUrl.trim();
    if (!/^https?:\/\//i.test(url)) return;
    setResolvingLink(true);
    const name = await resolveLinkTitle(url);
    setAttachments((old) => [...old, { key: `link-${Date.now()}`, name, size: 0, type: "link", url }]);
    setLinkUrl("");
    setResolvingLink(false);
  }
  async function update() {
    if (!title.trim() || !projectId || !ddl) return;
    setSaving(true);
    const response = await fetch(`/api/issues/${issue.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: title.trim(), description: description.trim(), type, projectId, priority, ddl,
        progressText, assigneeIds, attachments, actorId: currentUser.id,
      }),
    });
    setSaving(false); if (response.ok) { onUpdated(); onClose(); }
  }
  async function addComment() {
    if (!comment.trim()) return;
    setSaving(true);
    const response = await fetch(`/api/issues/${issue.id}/comments`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ authorId: currentUser.id, content: comment }) });
    setSaving(false); if (response.ok) { setComment(""); onUpdated(); }
  }
  const derivedStatus = statusFromProgress(issue.progress);
  return <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <aside className="drawer">
      <div className="drawer-head"><div><span>#{String(issue.id).padStart(4, "0")}</span><PriorityPill priority={priority} /><span className={`tiny-type type-${type}`}>{type}</span></div><button onClick={onClose}><X /></button></div>
      <div className="drawer-scroll">
        <section className="record-editor">
          <div className="type-toggle edit-type-toggle">
            <button type="button" className={type === "badcase" ? "active badcase" : ""} onClick={() => setType("badcase")}><AlertTriangle /><span><strong>Badcase</strong><small>问题与异常</small></span></button>
            <button type="button" className={type === "需求" ? "active demand" : ""} onClick={() => setType("需求")}><Sparkles /><span><strong>需求</strong><small>功能与优化</small></span></button>
          </div>
          <label className="field"><span>标题 <b>*</b></span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="field"><span>详细描述 <small>选填</small></span><textarea rows={5} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
          <div className="detail-attachments"><h4>补充资料 <em>{attachments.length}</em></h4>
          {!!attachments.length && <div className="attachments">{attachments.map((file) => <div className="attachment-item" key={file.key}><a href={file.url} target="_blank">{file.type === "link" ? <Link2 /> : <Paperclip />}<span><AttachmentName file={file} /><small>{file.type === "link" ? file.url : `${Math.max(1, Math.round(file.size / 1024))} KB`}</small></span><Download /></a><button type="button" onClick={() => setAttachments(attachments.filter((item) => item.key !== file.key))}><X size={14} /></button></div>)}</div>}
          <label className="upload-zone detail-upload"><input type="file" multiple onChange={uploadAttachment} /><Upload /><span><b>{uploading ? "正在上传…" : "上传文件"}</b><small>图片、文档、日志或压缩包</small></span></label>
          <div className="attachment-link-row"><Link2 size={16} /><input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} onKeyDown={(event) => event.key === "Enter" && (event.preventDefault(), addAttachmentLink())} placeholder="粘贴学城链接" /><button type="button" onClick={addAttachmentLink} disabled={resolvingLink || !/^https?:\/\//i.test(linkUrl.trim())}>{resolvingLink ? "解析中…" : "添加"}</button></div>
          </div>
          <div className="edit-form-grid">
            <label className="field"><span>所属项目 <b>*</b></span><select value={projectId} onChange={(e) => setProjectId(Number(e.target.value))}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label className="field"><span>优先级 <b>*</b></span><select value={priority} onChange={(e) => setPriority(e.target.value as Issue["priority"])}>{PRIORITIES.map((value) => <option key={value}>{value}</option>)}</select></label>
            <div className="field"><span>期望完成时间（DDL） <b>*</b></span><DatePicker value={ddl} onChange={setDdl} /></div>
            <label className="field"><span>承接人</span><select value="" onChange={(e) => { const id = Number(e.target.value); if (id && !assigneeIds.includes(id)) setAssigneeIds([...assigneeIds, id]); }}><option value="">添加承接人</option>{people.filter((p) => !assigneeIds.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}</select></label>
          </div>
          <div className="selected-people">{assigneeIds.map((id) => { const person = people.find((p) => p.id === id); return person ? <button type="button" key={id} onClick={() => setAssigneeIds(assigneeIds.filter((a) => a !== id))}>{person.displayName}<X size={12} /></button> : null; })}</div>
          <div className="detail-meta"><span><UserRound />提出人：{issue.submitter}</span><span><Clock3 />{fmtDate(issue.submittedAt, true)}</span></div>
        </section>
        <section className="progress-editor">
          <h3>处理说明</h3>
          <div className="derived-status"><span>当前状态</span><StatusPill status={derivedStatus} /></div>
          <label><span>进度说明</span><textarea rows={3} value={progressText} onChange={(e) => setProgressText(e.target.value)} placeholder="补充当前进展、阻塞点或下一步…" /></label>
          <button className="primary save-update" onClick={update} disabled={saving || !title.trim() || !projectId || !ddl}>{saving && <Loader2 className="spin" />}保存更新</button>
        </section>
        <section className="comments"><h3>处理备注 <em>{comments.length}</em></h3>
          <div className="comment-box"><textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="追加处理记录，支持多人协作…" rows={3} /><button onClick={addComment} disabled={!comment.trim() || saving}>发送</button></div>
          <div className="comment-list">{comments.map((item) => <div key={item.id}><div><p><b>{item.author}</b><span>{fmtDate(item.createdAt, true)}</span></p><div>{item.content}</div></div></div>)}{!comments.length && <div className="subtle-empty">还没有处理备注</div>}</div>
        </section>
      </div>
      <div className="drawer-foot"><span><Clock3 />DDL {fmtDate(ddl)} {isOverdue({ ...issue, ddl }) && <b>已逾期</b>}</span><StatusPill status={derivedStatus} /></div>
    </aside>
  </div>;
}
```

---

## 9. 全局样式 — app/globals.css

```css
@import "tailwindcss";

:root {
  --text: #111111;
  --title: #222222;
  --secondary: #666666;
  --muted: #999999;
  --line: #eeeeee;
  --line-strong: #e2e2e2;
  --page: #fafaf9;
  --surface: #ffffff;
  --soft: #f5f6fa;
  --aside: #f7faff;
  --active: #edf2ff;
  --hover: #f2f4f8;
  --selected: #f3f6fc;
  --brand: #315fdb;
  --brand-soft: #edf2ff;
  --progress-color: #168a96;
  --danger: #d94b55;
  --danger-soft: #fff0f1;
  --warning: #b9782d;
  --warning-soft: #fff5e8;
  --success: #2f8063;
  --success-soft: #edf7f2;
  --status-pending: #f2b84b;
  --status-active: #315fdb;
  --status-done: #d94b55;
  --people: #4f7469;
  --people-soft: #edf4f1;
  --demand: #315fdb;
  --demand-soft: #edf2ff;
  --slate: #68717d;
  --slate-soft: #f1f2f4;
  --blue: var(--brand);
  --blue-bright: var(--brand);
  --green: var(--success);
  --orange: var(--warning);
  --red: var(--danger);
}

* { box-sizing: border-box; }
html, body { margin: 0; width: 100%; min-height: 100%; background: var(--page); color: var(--text); }
body { font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", Helvetica, Arial, sans-serif; font-size: 14px; -webkit-font-smoothing: antialiased; }
button, input, select, textarea { font: inherit; }
button { cursor: pointer; }
button:disabled { opacity: .5; cursor: not-allowed; }

.app-shell { height: 100vh; padding: 0 20px 20px 0; display: flex; overflow: hidden; background: var(--page); }
.sidebar { min-width: 40px; height: 100%; padding: 0 8px 12px; display: flex; flex-direction: column; overflow: hidden; background: var(--aside); transition: width .18s ease; }
.brand { height: 64px; flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 4px 0 8px; }
.brand > strong { overflow: hidden; color: var(--title); font-family: FZLanTingHeiS-B-GB, "PingFang SC", sans-serif; font-size: 16px; font-weight: 500; line-height: 24px; white-space: nowrap; }
.side-nav { display: flex; flex-direction: column; gap: 4px; }
.side-nav button { width: 100%; height: 36px; padding: 0 10px; display: flex; align-items: center; gap: 10px; overflow: hidden; border: 0; border-radius: 8px; background: transparent; color: var(--title); text-align: left; }
.side-nav button:hover { background: var(--hover); }
.side-nav button.active { background: var(--active); color: var(--brand); }
.side-nav button > img { width: 16px; height: 16px; flex: none; }
.side-nav button span { min-width: 0; flex: 1; overflow: hidden; font-size: 14px; white-space: nowrap; text-overflow: ellipsis; }
.side-nav button em { min-width: 22px; height: 20px; padding: 0 6px; display: grid; place-items: center; border-radius: 10px; background: var(--brand-soft); color: var(--brand); font-size: 11px; font-style: normal; }
.side-summary { margin: auto 4px 12px; padding: 12px; border-radius: 8px; background: var(--soft); }
.side-summary > div:first-child { display: flex; align-items: baseline; justify-content: space-between; color: var(--secondary); font-size: 12px; }
.side-summary strong { color: var(--title); font-size: 20px; font-weight: 500; }
.mini-progress { height: 4px; margin: 9px 0 7px; overflow: hidden; border-radius: 4px; background: #e6e9ef; }
.mini-progress i { display: block; height: 100%; border-radius: inherit; background: var(--progress-color); }
.side-summary small { color: var(--muted); font-size: 11px; }
.user-card { min-height: 48px; display: flex; align-items: center; gap: 8px; padding: 8px 6px; border-top: 1px solid var(--line); }
.user-card { width: 100%; border-right: 0; border-bottom: 0; border-left: 0; color: inherit; background: transparent; text-align: left; }
.user-card:hover { background: var(--hover); }
.user-card div { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 2px; }
.user-card strong { color: var(--title); font-size: 12px; font-weight: 500; }
.user-card div span { color: var(--muted); font-size: 11px; }
.user-card > svg { color: var(--muted); }
.aside-divider { width: 6px; height: 100%; flex: none; position: relative; background: var(--aside); cursor: col-resize; }
.aside-divider::after { content: ""; width: 1px; position: absolute; inset: 0 auto 0 2px; background: transparent; }
.aside-divider:hover::after { background: #b9c9e8; }

.main { min-width: 0; height: 100%; flex: 1; display: flex; flex-direction: column; overflow: hidden; border-radius: 0 0 8px 0; background: var(--surface); }
.topbar { height: 64px; flex: none; padding: 0 20px; display: flex; align-items: center; gap: 16px; border-bottom: 1px solid var(--line); background: white; }
.list-search > img { width: 16px; height: 16px; opacity: .62; }
.list-search input::placeholder { color: #a1a8b4; }
.top-actions { margin-left: auto; display: flex; align-items: center; gap: 4px; }
.icon-btn { width: 32px; height: 32px; display: grid; place-items: center; border: 0; border-radius: 6px; color: var(--secondary); background: transparent; }
.icon-btn:hover { color: var(--title); background: var(--soft); }
.notification { position: relative; }
.notification i { width: 6px; height: 6px; position: absolute; top: 5px; right: 5px; border: 1px solid white; border-radius: 50%; background: var(--red); }
.sync-state { margin-left: 7px; display: flex; align-items: center; gap: 6px; color: var(--muted); font-size: 12px; }
.sync-state i { width: 7px; height: 7px; border-radius: 50%; background: var(--success); }

.primary, .secondary { min-height: 34px; padding: 0 14px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border-radius: 8px; font-size: 14px; font-weight: 400; white-space: nowrap; }
.primary { border: 1px solid var(--text); color: white; background: var(--text); }
.primary:hover { border-color: #333; background: #333; }
.secondary { border: 1px solid var(--line-strong); color: var(--title); background: white; }
.secondary:hover { background: var(--soft); }

.content { min-height: 0; flex: 1; padding: 20px; overflow: auto; }
.page-heading { margin-bottom: 20px; display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; }
.page-heading h1 { margin: 0 0 6px; color: var(--title); font-size: 20px; font-weight: 500; line-height: 28px; }
.page-heading p { margin: 0; color: var(--muted); font-size: 12px; line-height: 18px; }
.heading-actions { display: flex; gap: 8px; }

.metric-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 12px; }
.metric { min-height: 108px; padding: 14px 16px; display: flex; justify-content: space-between; border-radius: 8px; background: var(--soft); }
.metric > div { display: flex; flex-direction: column; }
.metric span { color: var(--secondary); font-size: 12px; }
.metric strong { margin: 7px 0 4px; color: var(--title); font-size: 20px; font-weight: 500; line-height: 26px; }
.metric small { color: var(--muted); font-size: 11px; }
.metric > i { width: 32px; height: 32px; display: grid; place-items: center; border-radius: 8px; background: white; }
.metric > i svg { width: 16px; height: 16px; }
.metric-blue > i { color: var(--blue); }.metric-red > i { color: var(--red); }.metric-orange > i { color: var(--orange); }.metric-green > i { color: var(--green); }

.panel { border-radius: 8px; background: white; }
.dashboard-grid { display: grid; grid-template-columns: 1.25fr .9fr 1fr; gap: 12px; margin-bottom: 12px; }
.dashboard-grid > .panel, .lower-grid > .panel { min-height: 276px; padding: 16px; border: 1px solid var(--line); }
.panel-title { display: flex; align-items: flex-start; justify-content: space-between; }
.panel-title h2 { margin: 0 0 3px; color: var(--title); font-size: 16px; font-weight: 500; line-height: 24px; }
.panel-title span { color: var(--muted); font-size: 12px; }
.panel-title button { padding: 0; display: flex; align-items: center; border: 0; color: var(--blue); background: transparent; font-size: 12px; }
.bar-chart { height: 198px; margin-top: 12px; padding: 16px 4px 0; display: flex; align-items: flex-end; gap: 12px; border-bottom: 1px solid var(--line); background: repeating-linear-gradient(to top, transparent 0 43px, #f2f3f5 44px); }
.bar-item { height: 100%; flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 7px; }
.bar-track { width: min(26px, 68%); flex: 1; display: flex; align-items: flex-end; }
.bar-track i { width: 100%; min-height: 10px; position: relative; border-radius: 4px 4px 0 0; background: var(--blue); }
.bar-track i span { position: absolute; top: -19px; left: 50%; transform: translateX(-50%); color: var(--secondary); font-size: 11px; font-style: normal; }
.bar-item > b { height: 22px; max-width: 60px; overflow: hidden; color: var(--secondary); font-size: 11px; font-weight: 400; white-space: nowrap; text-overflow: ellipsis; }
.status-chart { min-height: 205px; display: flex; align-items: center; justify-content: space-around; gap: 18px; }
.donut { width: 126px; height: 126px; flex: none; position: relative; display: grid; place-content: center; border-radius: 50%; background: conic-gradient(var(--status-pending) 0 var(--a), var(--status-active) var(--a) var(--b), var(--status-done) var(--b) var(--c), #d8dbe2 var(--c)); }
.donut::before { content: ""; position: absolute; inset: 14px; border-radius: 50%; background: white; }
.donut strong, .donut span { z-index: 1; text-align: center; }
.donut strong { color: var(--title); font-size: 20px; font-weight: 500; }.donut span { color: var(--muted); font-size: 11px; }
.legend { min-width: 64px; display: flex; flex-direction: column; gap: 12px; }
.legend div { display: flex; align-items: center; gap: 7px; color: var(--secondary); font-size: 12px; }
.legend i { width: 8px; height: 8px; flex: none; border-radius: 2px; }
.legend .legend-0 { background: var(--status-pending); }
.legend .legend-1 { background: var(--status-active); }
.legend .legend-2 { background: var(--status-done); }
.workload-list { margin-top: 16px; display: flex; flex-direction: column; gap: 12px; }
.workload-list > div { display: flex; align-items: center; gap: 8px; }
.workload-list .rank { width: 14px; color: var(--muted); font-size: 11px; }
.workload-list b { width: 40px; color: var(--title); font-size: 12px; font-weight: 500; }
.workload-list > div > strong { width: 14px; font-size: 12px; font-weight: 500; text-align: right; }
.load-track { height: 5px; flex: 1; overflow: hidden; border-radius: 4px; background: #e8eaf0; }
.load-track i { display: block; height: 100%; border-radius: inherit; background: var(--people); }
.lower-grid { display: grid; grid-template-columns: 1.65fr .75fr; gap: 12px; }
.lower-grid > .panel { min-height: 320px; }
.focus-table { margin-top: 12px; }
.table-head, .focus-table > button { display: grid; grid-template-columns: minmax(280px, 1.8fr) .7fr .55fr .55fr; gap: 12px; align-items: center; }
.table-head { height: 32px; padding: 0 8px; color: #888; font-size: 12px; }
.focus-table > button { width: 100%; min-height: 54px; padding: 8px; border: 0; border-top: 1px solid #f3f3f3; color: var(--text); background: transparent; text-align: left; }
.focus-table > button:hover { background: rgba(245, 246, 250, .7); }
.focus-title { min-width: 0; display: flex; align-items: center; gap: 8px; }
.focus-title > span { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.focus-title b { overflow: hidden; font-size: 13px; font-weight: 500; white-space: nowrap; text-overflow: ellipsis; }
.focus-title small { color: var(--muted); font-size: 11px; }
.activity-panel-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.activity-panel-head > .panel-title { min-width: 0; flex: 1; }
.activity-panel-head select { max-width: 116px; height: 30px; padding: 0 24px 0 8px; border: 1px solid var(--line-strong); border-radius: 6px; outline: 0; color: var(--secondary); background: white; font-size: 11px; }
.activity-list { max-height: 410px; margin-top: 16px; padding-right: 5px; display: flex; flex-direction: column; gap: 16px; overflow-y: auto; scrollbar-width: thin; scrollbar-color: #c9ced8 transparent; }
.activity-list::-webkit-scrollbar { width: 6px; }
.activity-list::-webkit-scrollbar-thumb { border-radius: 6px; background: #c9ced8; }
.activity-list::-webkit-scrollbar-track { background: transparent; }
.activity-list > div { display: flex; gap: 8px; }
.activity-list > div > span { display: flex; flex-direction: column; color: var(--secondary); font-size: 12px; line-height: 18px; }
.activity-list b { color: var(--title); font-weight: 500; }
.activity-list small { margin-top: 2px; color: var(--muted); font-size: 11px; }

.status { width: 50px; padding: 3px 0; display: inline-flex; align-items: center; justify-content: center; border-radius: 4px; font-size: 11px; white-space: nowrap; }
.status-待分配 { background: var(--slate-soft); color: var(--slate); }.status-开发中 { background: var(--brand-soft); color: var(--brand); }.status-已完成 { background: var(--success-soft); color: var(--success); }
.priority { padding: 0; display: inline-flex; color: var(--secondary); background: transparent; font-size: 11px; white-space: nowrap; }
.priority-P0, .priority-P1, .priority-P2 { color: var(--secondary); background: transparent; }
.priority b { font-weight: 500; }
.overdue-date { display: inline-flex; align-items: center; gap: 4px; color: var(--red) !important; }
.ddl-display { min-width: 0; display: flex; flex-direction: column; gap: 3px; white-space: nowrap; }
.ddl-display b { color: var(--title); font-size: 12px; font-weight: 400; }
.ddl-display small { color: var(--muted); font-size: 10px; }
.ddl-display.is-timeout b, .ddl-display.is-timeout small { color: var(--danger); }
.spin { animation: spin 1s linear infinite; } @keyframes spin { to { transform: rotate(360deg); } }

.registry { display: flex; flex-direction: column; gap: 12px; }
.filter-panel { position: relative; z-index: 5; border: 0; background: white; }
.filter-row { min-height: 48px; display: flex; align-items: center; gap: 8px; flex-wrap: nowrap; }
.list-search { width: auto; min-width: 160px; height: 36px; flex: 1.8 1 220px; display: flex; align-items: center; gap: 8px; padding: 0 10px; border: 1px solid var(--line-strong); border-radius: 8px; }
.list-search:focus-within { border-color: #aebce0; }
.list-search input { width: 100%; border: 0; outline: 0; color: var(--title); background: transparent; font-size: 14px; }
.multi-filter { min-width: 0; flex: 1 1 126px; position: relative; }
.filter-trigger { width: 100%; height: 36px; min-width: 0; padding: 0 10px; display: flex; align-items: center; gap: 7px; border: 1px solid var(--line-strong); border-radius: 8px; color: var(--secondary); background: white; user-select: none; }
.filter-trigger > svg:first-child { width: 16px; height: 16px; flex: none; }
.filter-trigger > span { max-width: 116px; flex: 1; overflow: hidden; color: var(--title); font-size: 13px; text-align: left; white-space: nowrap; text-overflow: ellipsis; }
.filter-trigger > em { min-width: 18px; height: 18px; padding: 0 5px; display: grid; place-items: center; border-radius: 9px; color: white; background: var(--blue); font-size: 10px; font-style: normal; }
.multi-filter.open > .filter-trigger { border-color: #aebce0; }
.multi-filter.open > .filter-trigger > svg:last-child { transform: rotate(180deg); }
.multi-menu { width: max(100%, 188px); max-height: 280px; padding: 5px; position: absolute; top: 41px; left: 0; z-index: 30; overflow-y: auto; border: 1px solid #eceff5; border-radius: 4px; background: white; box-shadow: 0 8px 24px rgba(28, 39, 64, .12); }
.multi-menu button { width: 100%; height: 36px; padding: 0 8px; display: flex; align-items: center; gap: 8px; border: 0; border-radius: 4px; color: var(--title); background: transparent; font-size: 13px; text-align: left; }
.multi-menu button:hover, .multi-menu button.selected { background: var(--soft); }
.filter-checkbox { width: 16px; height: 16px; flex: none; display: grid; place-items: center; border: 1px solid #c4cbd4; border-radius: 2px; background: white; }
.filter-checkbox.checked { border-color: var(--title); background: var(--title); }
.filter-checkbox svg { width: 14px; height: 14px; fill: none; stroke: white; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.reset { height: 32px; padding: 0 7px; display: flex; align-items: center; gap: 4px; border: 0; border-radius: 6px; color: var(--secondary); background: transparent; font-size: 12px; }
.reset:hover { background: var(--soft); }
.list-toolbar { height: 44px; display: flex; align-items: center; justify-content: space-between; color: var(--secondary); font-size: 12px; }
.list-toolbar b { color: var(--title); font-weight: 500; }
.toolbar-summary { display: flex; align-items: center; gap: 12px; }
.select-all-action { padding: 0; display: inline-flex; align-items: center; gap: 6px; border: 0; color: var(--secondary); background: transparent; font-size: 12px; }
.selected-count { color: var(--blue); }
.list-tools { display: flex; align-items: center; gap: 8px; }
.toolbar-new { min-height: 32px; padding-inline: 12px; font-size: 12px; }
.danger-button { min-height: 32px; padding: 0 11px; display: inline-flex; align-items: center; gap: 5px; border: 1px solid #f0b6bb; border-radius: 8px; color: #d9363e; background: #fff7f7; font-size: 12px; }
.danger-button:hover { border-color: #e98c94; background: #ffeded; }
.mode-switch { padding: 3px; display: flex; border-radius: 8px; background: var(--soft); }
.mode-switch button { height: 28px; padding: 0 10px; display: flex; align-items: center; gap: 5px; border: 0; border-radius: 6px; color: var(--secondary); background: transparent; font-size: 12px; }
.mode-switch button.active { color: var(--title); background: white; box-shadow: 0 1px 4px rgba(28, 39, 64, .08); }
.issue-table { overflow: visible; border-top: 1px solid var(--line); border-radius: 0; }
.issue-head, .issue-row { display: grid; grid-template-columns: 36px minmax(190px, 1.5fr) .6fr .5fr .5fr .65fr .7fr .55fr minmax(160px, .9fr) 36px; align-items: center; gap: 12px; }
.issue-head { height: 40px; padding: 0 18px; border-bottom: 1px solid var(--line); color: #888; background: white; font-size: 12px; }
.sort-header { min-width: 0; display: flex; align-items: center; gap: 5px; color: #888; font-size: 12px; text-align: left; }
.sort-header.active { color: var(--title); }
.sort-header > span:first-child { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.sort-actions { display: inline-flex; flex: none; align-items: center; gap: 1px; }
.sort-actions button { width: 17px; height: 20px; padding: 0; display: grid; place-items: center; border: 0; border-radius: 3px; color: #adb2ba; background: transparent; cursor: pointer; }
.sort-actions button:hover { color: var(--title); background: var(--soft); }
.sort-actions button.active { color: var(--blue); background: #edf3ff; }
.sort-actions svg { width: 11px; height: 11px; stroke-width: 1.8; }
.issue-row { width: 100%; min-height: 68px; padding: 9px 18px; border: 0; border-bottom: 1px solid #f3f3f3; color: var(--text); background: white; text-align: left; cursor: pointer; }
.issue-row:hover { background: rgba(245, 246, 250, .6); }
.issue-row.selected { background: var(--selected); }
.row-select, .row-delete { width: 30px; height: 30px; display: grid; place-items: center; border: 0; border-radius: 6px; background: transparent; }
.row-select:hover { background: #e9eef8; }
.row-delete { color: #a2a6ad; opacity: 0; }
.issue-row:hover .row-delete, .row-delete:focus-visible { opacity: 1; }
.row-delete:hover { color: var(--red); background: #ffeded; }
.issue-main { min-width: 0; display: flex; align-items: center; gap: 10px; }
.issue-main > span:nth-child(2) { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 4px; }
.issue-main b { overflow: hidden; color: var(--title); font-size: 14px; font-weight: 500; white-space: nowrap; text-overflow: ellipsis; }
.issue-main small { color: var(--muted); font-size: 12px; }
.issue-inline-progress { display: flex; align-items: center; gap: 6px; }
.issue-inline-progress input[type="range"] { width: 76px; height: 14px; margin: 0; appearance: none; border: 0; outline: 0; background: transparent; cursor: ew-resize; }
.issue-inline-progress input[type="range"]::-webkit-slider-runnable-track { height: 4px; border-radius: 4px; background: linear-gradient(to right, var(--progress-color) var(--progress), #e9ebef var(--progress)); }
.issue-inline-progress input[type="range"]::-webkit-slider-thumb { width: 10px; height: 10px; margin-top: -3px; appearance: none; border: 2px solid white; border-radius: 50%; background: var(--progress-color); box-shadow: 0 0 0 1px rgba(22,138,150,.35); opacity: 0; transition: opacity .12s; }
.issue-row:hover .issue-inline-progress input[type="range"]::-webkit-slider-thumb, .issue-inline-progress input[type="range"]:focus::-webkit-slider-thumb { opacity: 1; }
.issue-inline-progress.saving { opacity: .55; }
.issue-inline-progress > em { color: var(--muted); font-size: 10px; font-style: normal; }
.progress-cell { min-width: 0; display: flex; align-items: center; gap: 8px; }
.type-mark { width: 2px; height: 10px; display: block; flex: none; border-radius: 1px; }
.type-badcase { color: var(--danger); background-color: transparent; }.type-需求 { color: var(--demand); background-color: transparent; }
.project-name { width: fit-content; max-width: 100%; padding: 3px 6px; overflow: hidden; border-radius: 4px; color: var(--secondary); background: var(--soft); font-size: 11px; white-space: nowrap; text-overflow: ellipsis; }
.person-cell { min-width: 0; display: flex; align-items: center; gap: 5px; color: var(--secondary); font-size: 11px; }
.person-cell > span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.person-names { min-width: 0; position: relative; display: block; outline: none; }
.person-name { min-width: 0; display: block; overflow: hidden; color: var(--secondary); font-size: 11px; white-space: nowrap; text-overflow: ellipsis; }
.person-hover-card { width: max-content; max-width: 280px; padding: 7px 9px; position: absolute; left: 0; bottom: calc(100% + 7px); z-index: 60; visibility: hidden; border: 1px solid #30343b; border-radius: 6px; color: white; background: #30343b; box-shadow: 0 8px 20px rgba(17,24,39,.18); font-size: 11px; line-height: 16px; white-space: normal; opacity: 0; pointer-events: none; transform: translateY(3px); transition: opacity .12s ease, transform .12s ease, visibility .12s; }
.person-hover-card::after { content: ""; position: absolute; top: 100%; left: 14px; border: 5px solid transparent; border-top-color: #30343b; }
.person-names:hover .person-hover-card, .person-names:focus .person-hover-card { visibility: visible; opacity: 1; transform: translateY(0); }
.progress-cell { display: flex; align-items: center; gap: 7px; }
.progress-cell > i { height: 4px; flex: 1; overflow: hidden; border-radius: 4px; background: #e9ebef; }
.progress-cell > i b { display: block; height: 100%; border-radius: inherit; background: var(--progress-color); }
.progress-cell strong { width: 30px; color: var(--secondary); font-size: 11px; font-weight: 400; }
.add-row { width: 100%; height: 44px; display: flex; align-items: center; justify-content: center; gap: 5px; border: 0; color: var(--blue); background: white; font-size: 12px; }
.add-row:hover { background: var(--soft); }

.kanban { width: 100%; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; align-items: start; }
.kanban > section { min-width: 0; padding: 10px; border-radius: 8px; background: var(--soft); }
.kanban-head { padding: 0 2px 10px; display: flex; align-items: center; justify-content: space-between; }
.kanban-head > b { width: 22px; height: 20px; display: grid; place-items: center; border-radius: 10px; color: var(--secondary); background: #e5e7ec; font-size: 11px; font-weight: 500; }
.kanban-list { display: flex; flex-direction: column; gap: 8px; }
.kanban-list > button { width: 100%; padding: 12px; border: 1px solid var(--line); border-radius: 8px; color: var(--text); background: white; text-align: left; }
.kanban-list > button:hover { border-color: #cad3e5; }
.kanban-list > button > div:first-child { display: flex; align-items: center; gap: 5px; }
.tiny-type {