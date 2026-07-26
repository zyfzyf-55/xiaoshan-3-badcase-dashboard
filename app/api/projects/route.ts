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
