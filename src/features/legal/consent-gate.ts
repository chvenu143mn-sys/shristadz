export type LegalStatusDoc = {
  documentId: string;
  slug: string;
  title: string;
  isRequired: boolean;
  requiresAcceptance: boolean;
  latestVersionId: string | null;
  latestVersion: string | null;
  status: "CURRENT" | "NOT_ACCEPTED" | "REACCEPTANCE_REQUIRED" | "NOT_APPLICABLE";
};

export type PendingDoc = {
  documentId: string;
  slug: string;
  title: string;
  latestVersionId: string;
};

export type AcceptedDoc = { slug: string; title: string; version: string | null };

export function partitionLegalDocs(
  docs: LegalStatusDoc[] | null | undefined
): { blocking: PendingDoc[]; optional: PendingDoc[]; accepted: AcceptedDoc[] } {
  const blocking: PendingDoc[] = [];
  const optional: PendingDoc[] = [];
  const accepted: AcceptedDoc[] = [];
  for (const doc of docs ?? []) {
    if (doc.status === "CURRENT") {
      accepted.push({ slug: doc.slug, title: doc.title, version: doc.latestVersion });
      continue;
    }
    if (doc.status !== "NOT_ACCEPTED" || !doc.latestVersionId) continue;
    const pending: PendingDoc = {
      documentId: doc.documentId,
      slug: doc.slug,
      title: doc.title,
      latestVersionId: doc.latestVersionId,
    };
    if (doc.isRequired) blocking.push(pending);
    else optional.push(pending);
  }
  return { blocking, optional, accepted };
}

const HIDDEN_EXACT = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/settings/legal/consent",
];
const HIDDEN_PREFIXES = ["/auth/", "/onboarding"];

export function isHiddenConsentPage(pathname: string): boolean {
  return HIDDEN_EXACT.includes(pathname) || HIDDEN_PREFIXES.some((p) => pathname.startsWith(p));
}

export function shouldShowPreferences(input: {
  armed: boolean;
  dismissed: boolean;
  pathname: string;
  analyticsEnabled: boolean;
  trackingDecided: boolean;
  blockingCount: number;
  policyUpdatePending: boolean;
}): boolean {
  if (!input.armed || input.dismissed || input.policyUpdatePending) return false;
  if (isHiddenConsentPage(input.pathname)) return false;
  if (input.blockingCount > 0) return true;
  return input.analyticsEnabled && !input.trackingDecided;
}

export function canSavePreferences(
  blocking: readonly PendingDoc[],
  tickedIds: ReadonlySet<string>
): boolean {
  return blocking.every((doc) => tickedIds.has(doc.documentId));
}
