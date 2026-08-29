import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const admin = createAdminClient();
  const patch: Record<string, unknown> = {};
  if (typeof body?.title === "string") patch.title = body.title.trim().slice(0, 120);
  if (typeof body?.slug === "string") patch.slug = body.slug.trim().toLowerCase().slice(0, 80);
  if (typeof body?.content === "string") patch.content = body.content.slice(0, 50000);
  if (typeof body?.isPublished === "boolean") patch.isPublished = body.isPublished;
  if (Object.keys(patch).length === 0) return NextResponse.json({ error: "no changes" }, { status: 400 });
  const { data, error } = await admin.from("CmsPage").update(patch).eq("id", id).select("id, slug, title, content, isPublished, updatedAt").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ page: data });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const admin = createAdminClient();
  const { error } = await admin.from("CmsPage").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
