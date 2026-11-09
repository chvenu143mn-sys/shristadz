import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { cache } from "react";

export type LegalDocumentStatus =
  | "CURRENT"
  | "REACCEPTANCE_REQUIRED"
  | "NOT_ACCEPTED"
  | "REJECTED"
  | "NOT_APPLICABLE";

export type LegalStatusDocument = {
  documentId: string;
  slug: string;
  title: string;
  documentType: string;
  audience: string;
  isRequired: boolean;
  requiresAcceptance: boolean;
  defaultReacceptanceBehavior: "PROMPT" | "BLOCK";
  latestVersionId: string | null;
  latestVersion: string | null;
  latestSeverity: string | null;
  status: LegalDocumentStatus;
};

export type LegalPendingRequirement = {
  id: string;
  versionId: string;
  documentId: string;
  slug: string;
  title: string;
  version: string;
  changeSeverity: string;
  status: string;
  createdAt: string;
};

export type LegalPendingNotification = {
  id: string;
  versionId: string;
  documentId: string;
  slug: string;
  title: string;
  channel: string;
  status: string;
  createdAt: string;
};

export type LegalStatus = {
  documents: LegalStatusDocument[];
  pendingRequirements: LegalPendingRequirement[];
  pendingNotifications: LegalPendingNotification[];
  hasBlockingReacceptance: boolean;
};

export type LegalDocument = {
  document: {
    id: string;
    slug: string;
    title: string;
    documentType: string;
    audience: string;
    description: string | null;
    isRequired: boolean;
    requiresAcceptance: boolean;
    defaultReacceptanceBehavior: "PROMPT" | "BLOCK";
  };
  version: {
    id: string;
    version: string;
    majorVersion: number;
    minorVersion: number;
    content: string;
    changeSummary: string | null;
    changeSeverity: string;
    effectiveAt: string | null;
    publishedAt: string | null;
  } | null;
};

export const LEGAL_SOURCES = ["SIGNUP", "ONBOARDING", "POPUP", "SETTINGS", "UPLOAD", "ADMIN", "OTHER"] as const;
export const LEGAL_ACCEPTANCE_METHODS = ["CHECKBOX", "BUTTON", "LINK", "API", "OTHER"] as const;
export const CONSENT_PURPOSES = [
  "PERSONALIZED_RECOMMENDATIONS",
  "MARKETING_EMAIL",
  "MARKETING_SMS",
  "MARKETING_PUSH",
  "ANALYTICS",
  "OPTIONAL_TRACKING",
  "OTHER",
] as const;

export function isLegalSource(value: string): value is (typeof LEGAL_SOURCES)[number] {
  return (LEGAL_SOURCES as readonly string[]).includes(value);
}

export function isConsentPurpose(value: string): value is (typeof CONSENT_PURPOSES)[number] {
  return (CONSENT_PURPOSES as readonly string[]).includes(value);
}

export async function getLegalStatusData(
  supabase: SupabaseClient
): Promise<LegalStatus | null> {
  const { data, error } = await supabase.rpc("get_my_legal_status", {});
  if (error) throw error;
  return data as LegalStatus | null;
}

export async function acceptLegalVersion(
  supabase: SupabaseClient,
  input: {
    documentId: string;
    versionId: string;
    source: string;
    acceptanceMethod: string;
  }
): Promise<{ ok: boolean }> {
  const { data, error } = await supabase.rpc("accept_legal_version", {
    p_document_id: input.documentId,
    p_version_id: input.versionId,
    p_source: isLegalSource(input.source) ? input.source : "OTHER",
    p_acceptance_method: input.acceptanceMethod,
  });
  if (error) throw error;
  return data as { ok: boolean };
}

export async function rejectLegalPolicy(
  supabase: SupabaseClient,
  input: {
    documentId: string;
    versionId: string;
    source: string;
    acceptanceMethod: string;
  }
): Promise<{ ok: boolean }> {
  const { data, error } = await supabase.rpc("reject_legal_policy", {
    p_document_id: input.documentId,
    p_version_id: input.versionId,
    p_source: isLegalSource(input.source) ? input.source : "OTHER",
    p_acceptance_method: input.acceptanceMethod,
  });
  if (error) throw error;
  return data as { ok: boolean };
}

export async function getLegalDocumentData(
  supabase: SupabaseClient,
  slug: string
): Promise<LegalDocument | null> {
  const { data, error } = await supabase.rpc("get_legal_document", { p_slug: slug });
  if (error) throw error;
  return (data as LegalDocument | null) ?? null;
}

export type PublishedLegalDocument = {
  id: string;
  slug: string;
  title: string;
  documentType: string;
  audience: string;
  description: string | null;
  isRequired: boolean;
  latestVersion: string;
  effectiveAt: string | null;
};

export async function listPublishedLegalDocuments(
  supabase: SupabaseClient
): Promise<PublishedLegalDocument[]> {
  const { data, error } = await supabase
    .from("legal_documents")
    .select(
      "id, slug, title, document_type, audience, description, is_required, is_active, " +
        "legal_document_versions(id, version, status, effective_at)"
    )
    .eq("is_active", true)
    .order("title");
  if (error) throw error;

  const docs = (data as unknown as Array<{
    id: string;
    slug: string;
    title: string;
    document_type: string;
    audience: string;
    description: string | null;
    is_required: boolean;
    legal_document_versions?: Array<{
      id: string;
      version: string;
      status: string;
      effective_at: string | null;
    }>;
  }>) ?? [];

  return docs
    .map((d) => {
      const published = (d.legal_document_versions ?? [])
        .filter((v) => v.status === "PUBLISHED")
        .sort((a, b) => (b.effective_at ?? "").localeCompare(a.effective_at ?? ""))[0];
      if (!published) return null;
      return {
        id: d.id,
        slug: d.slug,
        title: d.title,
        documentType: d.document_type,
        audience: d.audience,
        description: d.description,
        isRequired: d.is_required,
        latestVersion: published.version,
        effectiveAt: published.effective_at,
      };
    })
    .filter((d): d is PublishedLegalDocument => d !== null);
}

export async function acknowledgeLegalUpdate(
  supabase: SupabaseClient,
  notificationId: string
): Promise<{ ok: boolean }> {
  const { data, error } = await supabase.rpc("acknowledge_legal_update", {
    p_notification_id: notificationId,
  });
  if (error) throw error;
  return data as { ok: boolean };
}

export async function grantConsent(
  supabase: SupabaseClient,
  purpose: string
): Promise<{ ok: boolean }> {
  const { data, error } = await supabase.rpc("grant_consent", { p_purpose: purpose });
  if (error) throw error;
  return data as { ok: boolean };
}

export async function withdrawConsent(
  supabase: SupabaseClient,
  purpose: string
): Promise<{ ok: boolean }> {
  const { data, error } = await supabase.rpc("withdraw_consent", { p_purpose: purpose });
  if (error) throw error;
  return data as { ok: boolean };
}

export type NotificationPreferences = {
  legal_updates_email: boolean;
  legal_updates_push: boolean;
  legal_updates_sms: boolean;
  product_updates_email: boolean;
  marketing_email: boolean;
};

export async function setNotificationPreferences(
  supabase: SupabaseClient,
  prefs: Partial<NotificationPreferences>
): Promise<{ ok: boolean; preferences: NotificationPreferences }> {
  const { data, error } = await supabase.rpc("set_notification_preferences", {
    p_prefs: prefs,
  });
  if (error) throw error;
  return data as { ok: boolean; preferences: NotificationPreferences };
}

export async function recordCommercialDisclosure(
  supabase: SupabaseClient,
  input: { videoId: string; disclosureType: string; brandId?: string }
): Promise<{ ok: boolean }> {
  const { data, error } = await supabase.rpc("record_commercial_disclosure", {
    p_video_id: input.videoId,
    p_disclosure_type: input.disclosureType,
    p_brand_id: input.brandId ?? null,
  });
  if (error) throw error;
  return data as { ok: boolean };
}

export const getCurrentLegalStatus = cache(async function getCurrentLegalStatus() {
  const supabase = await createClient();
  return getLegalStatusData(supabase);
});
