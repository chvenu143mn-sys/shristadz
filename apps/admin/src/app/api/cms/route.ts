import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

export async function GET(request: Request) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;
  const admin = createAdminClient();
  const { data, error } = await admin.from("CmsPage").select("id, slug, title, content, isPublished, updatedAt").order("updatedAt", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ pages: data ?? [] });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;
  const body = await request.json().catch(() => null);
  const title = String(body?.title ?? "").trim().slice(0, 120);
  const slug = String(body?.slug ?? "").trim().toLowerCase().slice(0, 80);
  const content = String(body?.content ?? "").slice(0, 50000);
  const isPublished = Boolean(body?.isPublished);
  if (!title || !slug) return NextResponse.json({ error: "title and slug required" }, { status: 400 });
  if (!/^[a-z0-9-]+$/.test(slug)) return NextResponse.json({ error: "slug must be a-z0-9-" }, { status: 400 });
  const admin = createAdminClient();
  const { data, error } = await admin.from("CmsPage").insert({ id: crypto.randomUUID(), slug, title, content, isPublished }).select("id, slug, title, content, isPublished, updatedAt").single();
  if (error) {
    if (error.message.includes("duplicate")) return NextResponse.json({ error: "slug already exists" }, { status: 400 });
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ page: data });
}
