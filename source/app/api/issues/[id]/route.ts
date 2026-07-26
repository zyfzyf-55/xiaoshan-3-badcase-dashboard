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
