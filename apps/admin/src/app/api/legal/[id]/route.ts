import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;

    const { id } = await params;
    const admin = createAdminClient();

    const { data: document, error } = await admin
      .from("legal_documents")
      .select("id, slug, title, document_type, audience, description, is_required, requires_acceptance, default_reacceptance_behavior, is_active, created_at, updated_at")
      .eq("id", id)
      .single();
    if (error) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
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
    return NextResponse.json({ error: "Failed to load legal document" }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;

    const { id } = await params;
    const body = await request.json().catch(() => null);

    const patch: Record<string, unknown> = {};
    if (typeof body?.title === "string") {
      const title = body.title.trim();
      if (!title || title.length > 200) {
        return NextResponse.json({ error: "Title must be 1–200 chars" }, { status: 400 });
      }
      patch.title = title;
    }
    if (typeof body?.description === "string") {
      const description = body.description.trim();
      if (description.length > 500) {
        return NextResponse.json({ error: "Description must be 500 chars or fewer" }, { status: 400 });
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
      .select("id, slug, title, is_active, description, default_reacceptance_behavior")
      .single();
    if (error) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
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
    return NextResponse.json({ error: "Failed to update legal document" }, { status: 500 });
  }
}
