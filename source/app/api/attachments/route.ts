import { NextResponse } from "next/server";
import { bindings } from "../../../lib/data";

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "请选择文件" }, { status: 400 });
  if (file.size > 10 * 1024 * 1024) return NextResponse.json({ error: "单个附件不能超过 10MB" }, { status: 400 });
  const safeName = file.name.replace(/[^\w.\-\u4e00-\u9fa5]/g, "_");
  const key = `${Date.now()}-${crypto.randomUUID()}-${safeName}`;
  await bindings().ATTACHMENTS.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type || "application/octet-stream" },
    customMetadata: { originalName: file.name },
  });
  return NextResponse.json({ attachment: { key, name: file.name, size: file.size, type: file.type || "application/octet-stream", url: `/api/attachments/${encodeURIComponent(key)}` } }, { status: 201 });
}
