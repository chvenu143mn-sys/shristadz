import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

const NAME_RE = /^[\s\S]{1,64}$/;
const SLUG_RE = /^[a-z0-9-]{1,64}$/;

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const { id } = await params;
    const body = await request.json().catch(() => null);
    const name = typeof body?.name === "string" ? body.name.trim() : null;
    const slug = typeof body?.slug === "string" ? body.slug.trim().toLowerCase() : null;
    if (name !== null && !NAME_RE.test(name)) {
      return adminError(request, "Name must be 1-64 characters", 400);
    }
    if (slug !== null && !SLUG_RE.test(slug)) {
      return adminError(request, "Slug must be lowercase letters, numbers, and hyphens (1-64 chars)", 400);
    }

    const admin = createAdminClient();
    const { data: existing, error: fetchErr } = await admin
      .from("Category")
      .select("id, name, slug")
      .eq("id", id)
      .maybeSingle();
    if (fetchErr) throw fetchErr;
    if (!existing) {
      return adminError(request, "Category not found", 404);
    }

    const nextName = name ?? existing.name;
    const nextSlug = slug ?? existing.slug;
    if (nextSlug !== existing.slug && (await slugTaken(admin, nextSlug, id))) {
      return adminError(request, `A category with slug "${nextSlug}" already exists`, 400);
    }

    const { data: updated, error: updateErr } = await admin
      .from("Category")
      .update({ name: nextName, slug: nextSlug })
      .eq("id", id)
      .select("id, name, slug")
      .maybeSingle();
    if (updateErr) throw updateErr;

    await logAdminAction({
      action: "category.update",
      resourceType: "Category",
      resourceId: id,
      before: existing,
      after: { name: nextName, slug: nextSlug },
      request,
    });

    return NextResponse.json({ ok: true, category: updated });
  } catch (error) {
    console.error("Admin category update error:", error);
    return adminError(request, "Failed to update category", 500);
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const { id } = await params;
    const admin = createAdminClient();

    const { data: existing, error: fetchErr } = await admin
      .from("Category")
      .select("id, name, slug")
      .eq("id", id)
      .maybeSingle();
    if (fetchErr) throw fetchErr;
    if (!existing) {
      return adminError(request, "Category not found", 404);
    }

    const { count, error: countErr } = await admin
      .from("Video")
      .select("id", { count: "exact", head: true })
      .eq("categoryId", id);
    if (countErr) throw countErr;
    if (count && count > 0) {
      return adminError(request, `${existing.name} is used by ${count} video${count === 1 ? "" : "s"}  -  reassign or delete them first`, 400);
    }

    const { error: deleteErr } = await admin.from("Category").delete().eq("id", id);
    if (deleteErr) throw deleteErr;

    await logAdminAction({
      action: "category.delete",
      resourceType: "Category",
      resourceId: id,
      before: existing,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin category delete error:", error);
    return adminError(request, "Failed to delete category", 500);
  }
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
