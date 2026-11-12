import { NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";
import type { Database } from "@/types/database.types";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const { id } = await params;
    const admin = createAdminClient();

    const { data: document, error } = await admin
      .from("legal_documents")
      .select("id, slug, title, document_type, category, audience, description, is_required, requires_acceptance, default_reacceptance_behavior, is_active, created_at, updated_at")
      .eq("id", id)
      .single();
    if (error) {
      return adminError(request, "Document not found", 404);
    }

    const { data: versions, error: versionsError } = await admin
      .from("legal_document_versions")
      .select("*")
      .eq("document_id", id)
      .order("major_version", { ascending: true })
      .order("minor_version", { ascending: true });
    if (versionsError) throw versionsError;

    return NextResponse.json({ document, versions: versions ?? [] });
  } catch (error) {
    console.error("Admin legal detail error:", error);
    return adminError(request, "Failed to load legal document", 500);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const { id } = await params;
    const body = await request.json().catch(() => null);

    const patch: Database["public"]["Tables"]["legal_documents"]["Update"] = {};
    const LEGAL_CATEGORIES = ["CONTRACT", "NOTICE", "OPTIONAL_CONSENT", "TRANSACTIONAL"];
    if (typeof body?.title === "string") {
      const title = body.title.trim();
      if (!title || title.length > 200) {
        return adminError(request, "Title must be 1–200 chars", 400);
      }
      patch.title = title;
    }
    if (LEGAL_CATEGORIES.includes(body?.category)) patch.category = body.category;
    if (typeof body?.description === "string") {
      const description = body.description.trim();
      if (description.length > 500) {
        return adminError(request, "Description must be 500 chars or fewer", 400);
      }
      patch.description = description || null;
    }
    if (typeof body?.isActive === "boolean") patch.is_active = body.isActive;
    if (body?.defaultReacceptanceBehavior === "PROMPT" || body?.defaultReacceptanceBehavior === "BLOCK") {
      patch.default_reacceptance_behavior = body.defaultReacceptanceBehavior;
    }
    patch.updated_by = auth.user.id;

    const admin = createAdminClient();
    const { data: updated, error } = await admin
      .from("legal_documents")
      .update(patch)
      .eq("id", id)
      .select("id, slug, title, is_active, category, description, default_reacceptance_behavior")
      .single();
    if (error) {
      return adminError(request, "Document not found", 404);
    }

    await logAdminAction({
      action: "UPDATE_LEGAL_DOCUMENT",
      resourceType: "legal_documents",
      resourceId: id,
      after: patch,
      request,
    });

    return NextResponse.json({ document: updated });
  } catch (error) {
    console.error("Admin legal update error:", error);
    return adminError(request, "Failed to update legal document", 500);
  }
}
