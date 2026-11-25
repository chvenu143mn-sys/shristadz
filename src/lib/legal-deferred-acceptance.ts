import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { acceptLegalVersion, acknowledgeNotice, getLegalStatusData } from "@/lib/legal";
import { partitionLegalDocs, type LegalStatusDoc } from "@/features/legal/consent-gate";

const SIGNUP_SLUGS = new Set([
  "terms-of-service",
  "community-guidelines",
  "content-copyright-policy",
  "privacy-policy",
]);

/**
 * Durable acceptance receipt for the email-confirmation signup path. Called on
 * the first successful sign-in after confirmation (and on onboarding), so a
 * user who ticked the box but whose client-side POST failed still ends up with
 * a server-written, idempotent acceptance row. Never blocks sign-in.
 */
export async function recordDeferredSignupAcceptances(supabase: SupabaseClient): Promise<boolean> {
  try {
    const status = await getLegalStatusData(supabase);
    if (!status) return false;
    const { blockingContracts, notices } = partitionLegalDocs(status.documents as LegalStatusDoc[]);
    let wrote = false;
    for (const doc of blockingContracts) {
      if (!SIGNUP_SLUGS.has(doc.slug) || !doc.latestVersionId) continue;
      try {
        await acceptLegalVersion(supabase, {
          documentId: doc.documentId,
          versionId: doc.latestVersionId,
          source: "SIGNUP",
          acceptanceMethod: "CHECKBOX",
        });
        wrote = true;
      } catch {
        // Superseded/inapplicable versions are answers, not faults.
      }
    }
    for (const doc of notices) {
      if (!SIGNUP_SLUGS.has(doc.slug) || !doc.latestVersionId) continue;
      try {
        await acknowledgeNotice(supabase, {
          documentId: doc.documentId,
          versionId: doc.latestVersionId,
          source: "SIGNUP",
          acceptanceMethod: "CHECKBOX",
        });
        wrote = true;
      } catch {
        // Already acknowledged is fine.
      }
    }
    return wrote;
  } catch {
    return false;
  }
}
