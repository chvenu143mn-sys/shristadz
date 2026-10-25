import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";
import { storageConfigured, uploadCategoryImage } from "@/lib/bunny";

const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;

    if (!storageConfigured()) {
      return adminError(request, "Image CDN is not configured  -  add BUNNY_STORAGE_ZONE, BUNNY_STORAGE_API_KEY, BUNNY_STORAGE_CDN_HOSTNAME", 503);
    }

    const { id } = await params;
    const form = await request.formData();
    const file = form.get("image");
    if (!(file instanceof File)) {
      return adminError(request, "Image file is required", 400);
    }
    if (file.size > MAX_BYTES) {
      return adminError(request, "Image must be smaller than 5 MB", 400);
    }

    const admin = createAdminClient();
    const { data: existing, error: fetchErr } = await admin
      .from("Category")
      .select("id")
      .eq("id", id)
      .maybeSingle();
    if (fetchErr) throw fetchErr;
    if (!existing) {
      return adminError(request, "Category not found", 404);
    }

    const bytes = await file.arrayBuffer();
    let imageUrl: string;
    try {
      imageUrl = await uploadCategoryImage(id, bytes);
    } catch (err) {
      console.error("Category image upload error:", err);
      const reason = err instanceof Error ? err.message : "unknown error";
      if (reason === "Unsupported image type") {
        return adminError(request, "That photo format isn't supported  -  use JPG, PNG, WebP or GIF", 400);
      }
      return adminError(request, `Image upload failed (${reason}). Use the Storage Zone PASSWORD (Storage → FTP & API Access), not the account/Stream API key, and set BUNNY_STORAGE_ENDPOINT to the regional hostname if the zone is outside DE.`, 502);
    }

    const { data: updated, error: updateErr } = await admin
      .from("Category")
      .update({ imageUrl })
      .eq("id", id)
      .select("id, name, slug, imageUrl")
      .maybeSingle();
    if (updateErr) throw updateErr;

    await logAdminAction({
      action: "category.image",
      resourceType: "Category",
      resourceId: id,
      after: { imageUrl },
      request,
    });

    return NextResponse.json({ ok: true, category: updated });
  } catch (error) {
    console.error("Admin category image error:", error);
    return adminError(request, "Failed to upload category image", 500);
  }
}
