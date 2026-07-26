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
