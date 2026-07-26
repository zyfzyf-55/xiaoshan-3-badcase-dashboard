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
