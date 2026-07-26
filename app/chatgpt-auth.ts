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
