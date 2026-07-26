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
