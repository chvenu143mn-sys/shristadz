export type LegalDocumentCategory = "CONTRACT" | "NOTICE" | "OPTIONAL_CONSENT" | "TRANSACTIONAL";

export type NoticeStatus = "UNSEEN" | "PRESENTED" | "ACKNOWLEDGED" | null;

export type LegalStatusDoc = {
  documentId: string;
  slug: string;
  title: string;
  isRequired: boolean;
  requiresAcceptance: boolean;
  latestVersionId: string | null;
  latestVersion: string | null;
  category?: LegalDocumentCategory;
  effectiveAt?: string | null;
  noticeStatus?: NoticeStatus;
  actionRequired?: boolean;
  status:
    | "CURRENT"
    | "NOT_ACCEPTED"
    | "REACCEPTANCE_REQUIRED"
    | "PRESENTED"
    | "REJECTED"
    | "NOT_APPLICABLE";
};

export type PendingDoc = {
  documentId: string;
  slug: string;
  title: string;
  latestVersionId: string;
  category?: LegalDocumentCategory;
  /** True when the user has previously rejected this version; an explicit
   * saved choice that is still honoured (required docs keep the accept-wall). */
  rejected?: boolean;
  /** Notice-only: current notice state (UNSEEN/PRESENTED/ACKNOWLEDGED). */
  noticeStatus?: NoticeStatus;
};

export type AcceptedDoc = { slug: string; title: string; version: string | null };
export type RejectedDoc = { slug: string; title: string; version: string | null };

export function partitionLegalDocs(
  docs: LegalStatusDoc[] | null | undefined
): {
  blockingContracts: PendingDoc[];
  notices: PendingDoc[];
  optional: PendingDoc[];
  accepted: AcceptedDoc[];
  rejected: RejectedDoc[];
} {
  const blockingContracts: PendingDoc[] = [];
  const notices: PendingDoc[] = [];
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
      // A rejected REQUIRED contract must stay on the accept-wall. Notices are
      // never blocked by rejection (notices cannot be rejected server-side).
      if (doc.isRequired && doc.category !== "NOTICE") {
        blockingContracts.push({
          documentId: doc.documentId,
          slug: doc.slug,
          title: doc.title,
          latestVersionId: doc.latestVersionId,
          category: doc.category,
          rejected: true,
        });
      }
      continue;
    }
    if (doc.category === "NOTICE") {
      // Notices are informational: presented/acknowledged, never blocking.
      notices.push({
        documentId: doc.documentId,
        slug: doc.slug,
        title: doc.title,
        latestVersionId: doc.latestVersionId,
        category: doc.category,
        noticeStatus: doc.noticeStatus,
      });
      continue;
    }
    if (doc.status !== "NOT_ACCEPTED" && doc.status !== "REACCEPTANCE_REQUIRED") continue;
    const pending: PendingDoc = {
      documentId: doc.documentId,
      slug: doc.slug,
      title: doc.title,
      latestVersionId: doc.latestVersionId,
      category: doc.category,
    };
    if (doc.isRequired) blockingContracts.push(pending);
    else optional.push(pending);
  }
  return { blockingContracts, notices, optional, accepted, rejected };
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
  policyUpdatePending: boolean;
  /** True once the provider's first /api/legal/status + /api/legal/consent
   * sync pass has finished. Before that, both purposes read "unknown" and
   * showing the dialog there used to flash it over every page on every fresh
   * boot for already-decided users. */
  stateResolved: boolean;
}): boolean {
  if (!input.armed || input.dismissed || input.policyUpdatePending) return false;
  if (!input.stateResolved) return false;
  if (isHiddenConsentPage(input.pathname)) return false;
  // The dialog controls ONLY tracking choices. Legal policy acceptance happens
  // at signup (Terms/Community/Copyright + statutory notices) and at checkout
  // (commercial terms); policy updates are handled by PolicyUpdateManager and
  // the DeclinedContractBanner. Pending documents never force this dialog.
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
  blockingContracts: readonly PendingDoc[],
  tickedIds: ReadonlySet<string>
): boolean {
  return blockingContracts.every((doc) => tickedIds.has(doc.documentId));
}
