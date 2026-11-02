import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const fields: Record<string, string> = {};
  try {
    const form = await request.formData();
    for (const key of ["title", "text", "url"]) {
      const value = form.get(key);
      if (typeof value === "string" && value.trim()) fields[key] = value.trim().slice(0, 2000);
    }
  } catch {
    // malformed form data  -  fall through to plain redirect
  }
  const target = new URL("/upload", request.url);
  if (fields.title) target.searchParams.set("share_title", fields.title);
  if (fields.text) target.searchParams.set("share_text", fields.text);
  if (fields.url) target.searchParams.set("share_url", fields.url);
  return NextResponse.redirect(target, 303);
}

export function GET(request: Request) {
  return NextResponse.redirect(new URL("/upload", request.url), 303);
}
