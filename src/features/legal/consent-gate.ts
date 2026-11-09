export type LegalStatusDoc = {
  documentId: string;
  slug: string;
  title: string;
  isRequired: boolean;
  requiresAcceptance: boolean;
  latestVersionId: string | null;
  latestVersion: string | null;
  status: "CURRENT" | "NOT_ACCEPTED" | "REACCEPTANCE_REQUIRED" | "REJECTED" | "NOT_APPLICABLE";
};

export type PendingDoc = {
  documentId: string;
  slug: string;
  title: string;
  latestVersionId: string;
  /** True when the user has previously rejected this version; an explicit
   * saved choice that is still honoured (required docs keep the accept-wall). */
  rejected?: boolean;
};

export type AcceptedDoc = { slug: string; title: string; version: string | null };
export type RejectedDoc = { slug: string; title: string; version: string | null };

export function partitionLegalDocs(
  docs: LegalStatusDoc[] | null | undefined
): {
  blocking: PendingDoc[];
  optional: PendingDoc[];
  accepted: AcceptedDoc[];
  rejected: RejectedDoc[];
} {
  const blocking: PendingDoc[] = [];
  const optional: PendingDoc[] = [];
  const accepted: AcceptedDoc[] = [];
  const rejected: RejectedDoc[] = [];
  for (const doc of docs ?? []) {
    if (doc.status === "CURRENT") {
      accepted.push({ slug: doc.slug, title: doc.title, version: doc.latestVersion });
      continue;
    }
    if (!doc.latestVersionId) continue;
    if (doc.status === "REJECTED") {
      rejected.push({ slug: doc.slug, title: doc.title, version: doc.latestVersion });
      // A rejected REQUIRED document must stay on the accept-wall.
      if (doc.isRequired) {
        blocking.push({
          documentId: doc.documentId,
          slug: doc.slug,
          title: doc.title,
          latestVersionId: doc.latestVersionId,
          rejected: true,
        });
      }
      continue;
    }
    if (doc.status !== "NOT_ACCEPTED") continue;
    const pending: PendingDoc = {
      documentId: doc.documentId,
      slug: doc.slug,
      title: doc.title,
      latestVersionId: doc.latestVersionId,
    };
    if (doc.isRequired) blocking.push(pending);
    else optional.push(pending);
  }
  return { blocking, optional, accepted, rejected };
}

const HIDDEN_EXACT = [
  "/login",
  // Second factor of the login flow. It is a credential step-up page, so the
  // dialog must not cover the OTP form - and for a blocking policy it cannot
  // even be dismissed. `/login` alone does not cover it (exact match).
  "/login/mfa",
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
  /** True once the provider's first /api/legal/status + /api/legal/consent
   * sync pass has finished. Before that, both purposes read "unknown" and
   * blockingCount is 0-by-absence-of-data  -  showing the dialog there used to
   * flash it over every page on every fresh boot for already-decided users. */
  stateResolved: boolean;
}): boolean {
  if (!input.armed || input.dismissed || input.policyUpdatePending) return false;
  if (!input.stateResolved) return false;
  if (isHiddenConsentPage(input.pathname)) return false;
  if (input.blockingCount > 0) return true;
  return input.analyticsEnabled && !input.trackingDecided;
}

/** "v2.1" style display: stored versions may already carry the "v" prefix
 * (the dialog used to print both and produce "vv2.1"). */
export function versionLabel(version: string | null | undefined): string {
  if (!version) return "v?";
  const trimmed = version.trim();
  if (/^v/i.test(trimmed)) return trimmed;
  return `v${trimmed}`;
}

export function canSavePreferences(
  blocking: readonly PendingDoc[],
  tickedIds: ReadonlySet<string>
): boolean {
  return blocking.every((doc) => tickedIds.has(doc.documentId));
}
