import { NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const { id } = await params;
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("legal_document_versions")
      .select("id, document_id, major_version, minor_version, version, content, change_summary, change_severity, status, requires_notification, requires_reacceptance, effective_at, published_at, superseded_at, created_by, reviewed_by, reviewed_at, approved_by, approved_at, published_by, created_at, updated_at")
      .eq("document_id", id)
      .order("major_version", { ascending: true })
      .order("minor_version", { ascending: true });
    if (error) throw error;

    return NextResponse.json({ versions: data ?? [] });
  } catch (error) {
    console.error("Admin legal versions list error:", error);
    return adminError(request, "Failed to load versions", 500);
  }
}
