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
