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
