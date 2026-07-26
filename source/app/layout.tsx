import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host") || "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
  const image = `${protocol}://${host}/og.png`;
  return {
    title: { default: "小闪 3.0 · Badcase & 需求管理台账", template: "%s · 小闪 3.0" },
    description: "Badcase 收集、需求分配、进度跟踪与组会看板一体化管理工具。",
    icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
    openGraph: {
      type: "website",
      title: "小闪 3.0 · Badcase & 需求管理台账",
      description: "让每一项问题都有明确去向。",
      images: [{ url: image, width: 1792, height: 1024, alt: "小闪 3.0 Badcase 与需求管理台账" }],
    },
    twitter: { card: "summary_large_image", title: "小闪 3.0 · Badcase & 需求管理台账", description: "让每一项问题都有明确去向。", images: [image] },
  };
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
