import { NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

const SERVICES = ["SUBSCRIPTION", "BRAND_ONBOARDING", "CREATOR_ONBOARDING"] as const;
type Service = (typeof SERVICES)[number];

type EnforcementRow = {
  service: string;
  document_id: string;
  enabled: boolean;
  title?: string;
  slug?: string;
};

export async function GET(request: Request) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const admin = createAdminClient();
    const { data, error } = await admin
      .from("service_legal_enforcement")
      .select("service, document_id, enabled, document:legal_documents(title, slug)")
      .order("service");
    if (error) throw error;

    const rows: EnforcementRow[] = (data ?? []).map((row: Record<string, unknown>) => {
      const doc = Array.isArray(row.document) ? row.document[0] : row.document;
      const meta = (doc ?? {}) as { title?: string; slug?: string };
      return {
        service: String(row.service),
        document_id: String(row.document_id),
        enabled: Boolean(row.enabled),
        title: meta.title,
        slug: meta.slug,
      };
    });
    return NextResponse.json({ rows });
  } catch (error) {
    console.error("Admin legal enforcement list error:", error);
    return adminError(request, "Failed to load service enforcement", 500);
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const body = await request.json().catch(() => null);
    const service = body?.service;
    const documentId = body?.documentId;
    const enabled = body?.enabled;

    if (typeof service !== "string" || !SERVICES.includes(service as Service)) {
      return adminError(request, "Valid service required", 400);
    }
    if (typeof documentId !== "string") {
      return adminError(request, "documentId required", 400);
    }
    if (typeof enabled !== "boolean") {
      return adminError(request, "enabled must be a boolean", 400);
    }

    const admin = createAdminClient();
    const { data: doc, error: docError } = await admin
      .from("legal_documents")
      .select("id, title, category")
      .eq("id", documentId)
      .single();
    if (docError) {
      return adminError(request, "Document not found", 404);
    }
    if (doc.category === "NOTICE") {
      return adminError(request, "Notices cannot be enforced as service requirements", 400);
    }

    const { data: inserted, error } = await admin
      .from("service_legal_enforcement")
      .upsert(
        { service, document_id: documentId, enabled, updated_by: auth.user.id },
        { onConflict: "service,document_id" }
      )
      .select("service, document_id, enabled")
      .single();
    if (error) {
      // The DB guard rejects enabling without a published, effective version.
      const message = String(error.message ?? "Failed to update enforcement");
      if (/no published effective version/.test(message)) {
        return adminError(request, "Cannot enable enforcement: the document has no published, effective version", 400);
      }
      throw error;
    }

    await logAdminAction({
      action: "UPDATE_SERVICE_LEGAL_ENFORCEMENT",
      resourceType: "service_legal_enforcement",
      resourceId: `${service}:${documentId}`,
      after: { service, documentId, enabled, documentTitle: doc.title },
      request,
    });

    return NextResponse.json({ row: inserted }, { status: 200 });
  } catch (error) {
    console.error("Admin legal enforcement update error:", error);
    return adminError(request, "Failed to update service enforcement", 500);
  }
}
