import { partitionLegalDocs, type LegalStatusDoc } from "./consent-gate";

export const SIGNUP_ACCEPTANCE_SLUGS = ["terms-of-service", "privacy-policy"] as const;

export async function recordSignupAcceptances(): Promise<void> {
  try {
    const res = await fetch("/api/legal/status", { credentials: "include" });
    if (!res.ok) return;
    const json = await res.json().catch(() => null);
    const documents: LegalStatusDoc[] = Array.isArray(json?.status?.documents)
      ? json.status.documents
      : [];
    const { blocking, optional } = partitionLegalDocs(documents);
    const wanted = new Set<string>(SIGNUP_ACCEPTANCE_SLUGS);
    for (const doc of [...blocking, ...optional]) {
      if (!wanted.has(doc.slug)) continue;
      try {
        await fetch("/api/legal/accept", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId: doc.documentId,
            versionId: doc.latestVersionId,
            source: "SIGNUP",
            acceptanceMethod: "CHECKBOX",
          }),
        });
      } catch {
        continue;
      }
    }
  } catch {
    return;
  }
}
