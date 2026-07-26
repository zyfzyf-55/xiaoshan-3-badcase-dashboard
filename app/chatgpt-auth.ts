import { headers } from "next/headers";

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

/**
 * 在 CatPaw cloudnative 环境中，美团 SSO 网关会注入用户身份相关的请求头。
 * 这里兼容多种常见的头命名，保证能取到登录用户。
 */
export async function getChatGPTUser(): Promise<ChatGPTUser | null> {
  const requestHeaders = await headers();

  // 美团 SSO 常见头：ssoid / x-sso-username / x-employee-name 等
  const email =
    requestHeaders.get("oai-authenticated-user-email") ||
    requestHeaders.get("x-sso-email") ||
    requestHeaders.get("x-mis") ||
    requestHeaders.get("x-employee-email") ||
    "";

  const fullNameRaw =
    requestHeaders.get("oai-authenticated-user-full-name") ||
    requestHeaders.get("x-sso-username") ||
    requestHeaders.get("x-employee-name") ||
    requestHeaders.get("x-display-name") ||
    "";

  const encoding = requestHeaders.get("oai-authenticated-user-full-name-encoding");
  const fullName =
    fullNameRaw &&
    (encoding === "percent-encoded-utf-8" || /%[0-9A-Fa-f]{2}/.test(fullNameRaw))
      ? safeDecodeURIComponent(fullNameRaw)
      : fullNameRaw || null;

  if (!email && !fullName) return null;

  const account = email || fullName || "";
  const display = fullName || email || account;

  return {
    displayName: display,
    email: account,
    fullName: fullName ?? null,
  };
}

export async function requireChatGPTUser(
  returnTo: string,
): Promise<ChatGPTUser> {
  const user = await getChatGPTUser();
  if (user) return user;
  // 无登录态时返回一个 401，前端可引导刷新或联系管理员
  throw new Error("UNAUTHENTICATED");
}

export function chatGPTSignInPath(returnTo: string): string {
  return `/?return_to=${encodeURIComponent(returnTo)}`;
}

export function chatGPTSignOutPath(returnTo = "/"): string {
  return `/?return_to=${encodeURIComponent(returnTo)}`;
}
