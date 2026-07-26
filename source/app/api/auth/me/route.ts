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
