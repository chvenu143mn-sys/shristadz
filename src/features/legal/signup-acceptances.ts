import { partitionLegalDocs, type LegalStatusDoc } from "./consent-gate";

export const SIGNUP_ACCEPTANCE_SLUGS = [
  "terms-of-service",
  "community-guidelines",
  "content-copyright-policy",
  "privacy-policy",
] as const;

export async function recordSignupAcceptances(): Promise<void> {
  try {
    const res = await fetch("/api/legal/status", { credentials: "include" });
    if (!res.ok) return;
    const json = await res.json().catch(() => null);
    const documents: LegalStatusDoc[] = Array.isArray(json?.status?.documents)
      ? json.status.documents
      : [];
    const { blockingContracts, notices } = partitionLegalDocs(documents);
    const wanted = new Set<string>(SIGNUP_ACCEPTANCE_SLUGS);
    const post = async (url: string, body: Record<string, unknown>) => {
      try {
        await fetch(url, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      } catch {
        // Best-effort: a failed mirror never blocks signup.
      }
    };
    // Contracts (Terms of Service) are mirror-accepted; notices (Privacy
    // Policy) are acknowledged — never accepted as contracts. Both are scoped
    // to the two signup documents.
    for (const doc of blockingContracts) {
      if (!wanted.has(doc.slug)) continue;
      await post("/api/legal/accept", {
        documentId: doc.documentId,
        versionId: doc.latestVersionId,
        source: "SIGNUP",
        acceptanceMethod: "CHECKBOX",
      });
    }
    for (const doc of notices) {
      if (!wanted.has(doc.slug)) continue;
      await post("/api/legal/notice", {
        documentId: doc.documentId,
        versionId: doc.latestVersionId,
        source: "SIGNUP",
        acceptanceMethod: "CHECKBOX",
      });
    }
  } catch {
    return;
  }
}
