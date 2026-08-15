import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

const DOCUMENT_TYPES = [
  "TERMS_OF_SERVICE",
  "PRIVACY_POLICY",
  "COMMUNITY_GUIDELINES",
  "CONTENT_COPYRIGHT_POLICY",
  "GRIEVANCE_POLICY",
  "COOKIE_TRACKING_POLICY",
  "COMMERCIAL_CONTENT_POLICY",
  "SUBSCRIPTION_REFUND_POLICY",
  "CREATOR_TERMS",
  "INFLUENCER_TERMS",
  "BRAND_SELLER_AGREEMENT",
  "PRODUCT_LISTING_COMMERCE_POLICY",
];

const AUDIENCES = ["ALL_USERS", "USER", "CREATOR", "INFLUENCER", "BRAND", "SELLER", "AFFILIATE"];

export async function GET(request: Request) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;

    const admin = createAdminClient();
    const { data: documents, error } = await admin
      .from("legal_documents")
      .select("id, slug, title, document_type, audience, is_required, requires_acceptance, default_reacceptance_behavior, is_active, created_at, updated_at")
      .order("title", { ascending: true });
    if (error) throw error;

    const { data: versions, error: versionsError } = await admin
      .from("legal_document_versions")
      .select("id, document_id, version, status, change_severity, effective_at, published_at, created_at")
      .order("major_version", { ascending: false })
      .order("minor_version", { ascending: false });
    if (versionsError) throw versionsError;

    const byDoc = new Map<string, typeof versions>();
    for (const v of versions ?? []) {
      const list = byDoc.get(v.document_id) ?? [];
      list.push(v);
      byDoc.set(v.document_id, list);
    }

    const rows = (documents ?? []).map((d) => {
      const docVersions = byDoc.get(d.id) ?? [];
      const latest = docVersions[0] ?? null;
      return {
        id: d.id,
        slug: d.slug,
        title: d.title,
        documentType: d.document_type,
        audience: d.audience,
        isRequired: d.is_required,
        requiresAcceptance: d.requires_acceptance,
        defaultReacceptanceBehavior: d.default_reacceptance_behavior,
        isActive: d.is_active,
        versionCount: docVersions.length,
        latestVersion: latest?.version ?? null,
        latestStatus: latest?.status ?? "DRAFT",
        latestSeverity: latest?.change_severity ?? null,
        effectiveAt: latest?.effective_at ?? null,
      };
    });

    return NextResponse.json({ documents: rows });
  } catch (error) {
    console.error("Admin legal list error:", error);
    return NextResponse.json({ error: "Failed to load legal documents" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;

    const body = await request.json().catch(() => null);
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const slug = typeof body?.slug === "string" ? body.slug.trim().toLowerCase() : "";
    const documentType = body?.documentType;
    const audience = body?.audience ?? "ALL_USERS";
    const description = typeof body?.description === "string" ? body.description.trim() : null;
    const isRequired = body?.isRequired !== false;
    const requiresAcceptance = body?.requiresAcceptance !== false;
    const defaultReacceptanceBehavior = body?.defaultReacceptanceBehavior === "BLOCK" ? "BLOCK" : "PROMPT";
    const content = typeof body?.content === "string" ? body.content.trim() : "";
    const changeSeverity = ["MINOR", "IMPORTANT", "MATERIAL", "CRITICAL"].includes(body?.changeSeverity)
      ? body.changeSeverity
      : "MINOR";
    const requiresNotification = body?.requiresNotification !== false;
    const requiresReacceptance = body?.requiresReacceptance === true;

    if (!title || title.length > 200) {
      return NextResponse.json({ error: "A title (1–200 chars) is required" }, { status: 400 });
    }
    if (!slug || !/^[a-z0-9-]+$/.test(slug) || slug.length > 100) {
      return NextResponse.json({ error: "Slug must be lowercase letters, numbers and hyphens" }, { status: 400 });
    }
    if (!DOCUMENT_TYPES.includes(documentType)) {
      return NextResponse.json({ error: "Valid document type required" }, { status: 400 });
    }
    if (!AUDIENCES.includes(audience)) {
      return NextResponse.json({ error: "Valid audience required" }, { status: 400 });
    }
    if (description && description.length > 500) {
      return NextResponse.json({ error: "Description must be 500 chars or fewer" }, { status: 400 });
    }
    if (!content || content.length < 200) {
      return NextResponse.json({ error: "Draft content must be provided (at least 200 characters)" }, { status: 400 });
    }

    const admin = createAdminClient();
    const actorId = auth.user.id;

    const { data: doc, error: docError } = await admin
      .from("legal_documents")
      .insert({
        slug,
        title,
        document_type: documentType,
        audience,
        description,
        is_required: isRequired,
        requires_acceptance: requiresAcceptance,
        default_reacceptance_behavior: defaultReacceptanceBehavior,
        is_active: true,
        created_by: actorId,
        updated_by: actorId,
      })
      .select("id, slug, title, document_type, audience")
      .single();
    if (docError) {
      if (docError.code === "23505") {
        return NextResponse.json({ error: "A document with that slug already exists" }, { status: 409 });
      }
      throw docError;
    }

    const { data: version, error: versionError } = await admin
      .from("legal_document_versions")
      .insert({
        document_id: doc.id,
        major_version: 1,
        minor_version: 0,
        content,
        change_summary: typeof body?.changeSummary === "string" && body.changeSummary.trim() ? body.changeSummary.trim() : null,
        change_severity: changeSeverity,
        status: "DRAFT",
        requires_notification: requiresNotification,
        requires_reacceptance: requiresReacceptance,
        created_by: actorId,
      })
      .select("id, version, status")
      .single();
    if (versionError) throw versionError;

    await logAdminAction({
      action: "CREATE_LEGAL_DOCUMENT",
      resourceType: "legal_documents",
      resourceId: doc.id,
      after: { slug, title, documentType, audience, version: version.version },
      request,
    });

    return NextResponse.json({ document: { id: doc.id, slug: doc.slug, title: doc.title, documentType: doc.document_type, audience: doc.audience, version: version.version } }, { status: 201 });
  } catch (error) {
    console.error("Admin legal create error:", error);
    return NextResponse.json({ error: "Failed to create legal document" }, { status: 500 });
  }
}
