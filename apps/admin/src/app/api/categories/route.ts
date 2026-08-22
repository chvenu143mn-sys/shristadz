import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

const NAME_RE = /^[\s\S]{1,64}$/;
const SLUG_RE = /^[a-z0-9-]{1,64}$/;

async function loadRows(admin: ReturnType<typeof createAdminClient>) {
  const { data: categories, error } = await admin
    .from("Category")
    .select("id, name, slug, imageUrl")
    .order("name", { ascending: true });
  if (error) throw error;

  const ids = (categories ?? []).map((c) => c.id);
  const counts: Record<string, number> = {};
  if (ids.length > 0) {
    const { data: grouped } = await admin
      .from("Video")
      .select("categoryId")
      .eq("status", "PUBLISHED")
      .in("categoryId", ids);
    for (const v of grouped ?? []) counts[v.categoryId] = (counts[v.categoryId] ?? 0) + 1;
  }

  return (categories ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    imageUrl: (c.imageUrl as string | null) ?? null,
    videos: counts[c.id] ?? 0,
  }));
}

async function slugTaken(
  admin: ReturnType<typeof createAdminClient>,
  slug: string,
  excludeId?: string
): Promise<boolean> {
  let query = admin.from("Category").select("id").eq("slug", slug);
  if (excludeId) query = query.neq("id", excludeId);
  const { data } = await query.maybeSingle();
  return !!data;
}

export async function GET(request: Request) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const rows = await loadRows(admin);
    return NextResponse.json({ categories: rows });
  } catch (error) {
    console.error("Admin categories API error:", error);
    return NextResponse.json({ error: "Failed to fetch categories" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;

    const body = await request.json().catch(() => null);
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const slug = typeof body?.slug === "string" ? body.slug.trim().toLowerCase() : "";
    if (!NAME_RE.test(name)) {
      return NextResponse.json({ error: "Name must be 1-64 characters" }, { status: 400 });
    }
    if (!SLUG_RE.test(slug)) {
      return NextResponse.json({ error: "Slug must be lowercase letters, numbers, and hyphens (1-64 chars)" }, { status: 400 });
    }

    const admin = createAdminClient();
    if (await slugTaken(admin, slug)) {
      return NextResponse.json({ error: `A category with slug "${slug}" already exists` }, { status: 400 });
    }

    const { data: inserted, error: insertErr } = await admin
      .from("Category")
      .insert({ id: crypto.randomUUID(), name, slug })
      .select("id, name, slug")
      .maybeSingle();
    if (insertErr) throw insertErr;

    await logAdminAction({
      action: "category.create",
      resourceType: "Category",
      resourceId: inserted?.id,
      after: { name, slug },
      request,
    });

    return NextResponse.json({ ok: true, category: { ...inserted, imageUrl: null, videos: 0 } });
  } catch (error) {
    console.error("Admin category create error:", error);
    return NextResponse.json({ error: "Failed to create category" }, { status: 500 });
  }
}
