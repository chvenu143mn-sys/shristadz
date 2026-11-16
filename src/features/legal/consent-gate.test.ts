import { describe, expect, it } from "vitest";
import {
  canSavePreferences,
  isHiddenConsentPage,
  partitionLegalDocs,
  shouldShowPreferences,
  versionLabel,
  type LegalStatusDoc,
} from "./consent-gate";

const doc = (over: Partial<LegalStatusDoc> = {}): LegalStatusDoc => ({
  documentId: "doc-1",
  slug: "terms-of-service",
  title: "Terms of Service",
  isRequired: true,
  requiresAcceptance: true,
  latestVersionId: "ver-1",
  latestVersion: "1.0",
  category: "CONTRACT",
  status: "NOT_ACCEPTED",
  ...over,
});

const base = {
  armed: true,
  dismissed: false,
  pathname: "/feed",
  analyticsEnabled: true,
  trackingDecided: false,
  policyUpdatePending: false,
  stateResolved: true,
};

describe("partitionLegalDocs", () => {
  it("routes never-accepted required contracts to blockingContracts", () => {
    const { blockingContracts, optional, accepted, notices } = partitionLegalDocs([doc()]);
    expect(blockingContracts).toHaveLength(1);
    expect(blockingContracts[0]).toEqual({
      documentId: "doc-1",
      slug: "terms-of-service",
      title: "Terms of Service",
      latestVersionId: "ver-1",
      category: "CONTRACT",
    });
    expect(optional).toHaveLength(0);
    expect(accepted).toHaveLength(0);
    expect(notices).toHaveLength(0);
  });

  it("routes never-accepted optional contracts to optional", () => {
    const { blockingContracts, optional } = partitionLegalDocs([doc({ isRequired: false })]);
    expect(blockingContracts).toHaveLength(0);
    expect(optional).toHaveLength(1);
  });

  it("routes CURRENT documents to accepted", () => {
    const { accepted } = partitionLegalDocs([doc({ status: "CURRENT" })]);
    expect(accepted).toEqual([{ slug: "terms-of-service", title: "Terms of Service", version: "1.0" }]);
  });

  it("routes pending reacceptance contracts to blockingContracts", () => {
    const { blockingContracts } = partitionLegalDocs([doc({ status: "REACCEPTANCE_REQUIRED" })]);
    expect(blockingContracts).toHaveLength(1);
  });

  it("drops NOT_APPLICABLE and unpublished documents", () => {
    const { blockingContracts, optional, accepted } = partitionLegalDocs([
      doc({ documentId: "b", status: "NOT_APPLICABLE" }),
      doc({ documentId: "c", latestVersionId: null }),
    ]);
    expect(blockingContracts).toHaveLength(0);
    expect(optional).toHaveLength(0);
    expect(accepted).toHaveLength(0);
  });

  it("tolerates null/undefined input", () => {
    expect(partitionLegalDocs(null)).toEqual({
      blockingContracts: [],
      notices: [],
      optional: [],
      accepted: [],
      rejected: [],
    });
    expect(partitionLegalDocs(undefined)).toEqual({
      blockingContracts: [],
      notices: [],
      optional: [],
      accepted: [],
      rejected: [],
    });
  });

  it("keeps rejected required contracts on the accept-wall and records the rejection", () => {
    const { blockingContracts, rejected } = partitionLegalDocs([doc({ status: "REJECTED" })]);
    expect(blockingContracts).toHaveLength(1);
    expect(blockingContracts[0]).toEqual({
      documentId: "doc-1",
      slug: "terms-of-service",
      title: "Terms of Service",
      latestVersionId: "ver-1",
      category: "CONTRACT",
      rejected: true,
    });
    expect(rejected).toEqual([{ slug: "terms-of-service", title: "Terms of Service", version: "1.0" }]);
  });

  it("moves rejected optional contracts out of the ask list", () => {
    const { blockingContracts, optional, rejected } = partitionLegalDocs([
      doc({ documentId: "a", isRequired: false, status: "REJECTED" }),
    ]);
    expect(blockingContracts).toHaveLength(0);
    expect(optional).toHaveLength(0);
    expect(rejected).toHaveLength(1);
  });

  it("routes notices to the informational list - never blocking, even when not acknowledged", () => {
    const { blockingContracts, notices, accepted } = partitionLegalDocs([
      doc({ documentId: "n1", slug: "privacy-policy", title: "Privacy Policy", category: "NOTICE", status: "NOT_ACCEPTED" }),
      doc({ documentId: "n2", slug: "privacy-policy-2", title: "Privacy Policy 2", category: "NOTICE", status: "PRESENTED" }),
    ]);
    expect(blockingContracts).toHaveLength(0);
    expect(notices).toHaveLength(2);
    expect(accepted).toHaveLength(0);
  });

  it("routes acknowledged notices to accepted", () => {
    const { notices, accepted } = partitionLegalDocs([
      doc({ documentId: "n1", slug: "privacy-policy", title: "Privacy Policy", category: "NOTICE", status: "CURRENT" }),
    ]);
    expect(notices).toHaveLength(0);
    expect(accepted).toHaveLength(1);
  });
});

describe("isHiddenConsentPage", () => {
  it("hides on credential, auth and onboarding routes", () => {
    expect(isHiddenConsentPage("/login")).toBe(true);
    // Second factor of login: a blocking dialog here would cover the OTP form.
    expect(isHiddenConsentPage("/login/mfa")).toBe(true);
    expect(isHiddenConsentPage("/signup")).toBe(true);
    expect(isHiddenConsentPage("/forgot-password")).toBe(true);
    expect(isHiddenConsentPage("/reset-password")).toBe(true);
    expect(isHiddenConsentPage("/auth/verify-email")).toBe(true);
    expect(isHiddenConsentPage("/onboarding")).toBe(true);
  });

  it("hides on the consent management page itself", () => {
    expect(isHiddenConsentPage("/settings/legal/consent")).toBe(true);
  });

  it("shows everywhere else", () => {
    expect(isHiddenConsentPage("/feed")).toBe(false);
    expect(isHiddenConsentPage("/settings")).toBe(false);
    expect(isHiddenConsentPage("/legal/cookies")).toBe(false);
  });
});

describe("shouldShowPreferences", () => {
  it("shows for undecided tracking with the analytics key present", () => {
    expect(shouldShowPreferences(base)).toBe(true);
  });

  it("stays hidden until armed", () => {
    expect(shouldShowPreferences({ ...base, armed: false })).toBe(false);
  });

  it("stays hidden after dismissal or save", () => {
    expect(shouldShowPreferences({ ...base, dismissed: true })).toBe(false);
  });

  it("stays hidden on credential pages", () => {
    expect(shouldShowPreferences({ ...base, pathname: "/login" })).toBe(false);
  });

  it("stays hidden when tracking is decided and nothing blocks", () => {
    expect(shouldShowPreferences({ ...base, trackingDecided: true })).toBe(false);
  });

  it("never shows for pending legal documents — policy acceptance lives at signup/checkout", () => {
    expect(shouldShowPreferences({ ...base, trackingDecided: true })).toBe(false);
    expect(shouldShowPreferences({ ...base, analyticsEnabled: false, trackingDecided: true })).toBe(false);
  });

  it("hides while a blocking policy update is pending", () => {
    expect(shouldShowPreferences({ ...base, policyUpdatePending: true })).toBe(false);
  });

  it("never shows when there is nothing to decide", () => {
    expect(shouldShowPreferences({ ...base, analyticsEnabled: false, trackingDecided: false })).toBe(false);
  });

  it("stays hidden while the first server status sync has not finished", () => {
    expect(shouldShowPreferences({ ...base, stateResolved: false })).toBe(false);
  });
});

describe("versionLabel", () => {
  it("never doubles the v prefix", () => {
    expect(versionLabel("v2.1")).toBe("v2.1");
    expect(versionLabel("2.1")).toBe("v2.1");
    expect(versionLabel("V2.1")).toBe("V2.1");
    expect(versionLabel(null)).toBe("v?");
    expect(versionLabel(undefined)).toBe("v?");
  });
});

describe("canSavePreferences", () => {
  const blocking = partitionLegalDocs([doc({ documentId: "a" }), doc({ documentId: "b" })]).blockingContracts;

  it("allows saving with no blocking documents", () => {
    expect(canSavePreferences([], new Set())).toBe(true);
  });

  it("blocks save until every blocking document is ticked", () => {
    expect(canSavePreferences(blocking, new Set())).toBe(false);
    expect(canSavePreferences(blocking, new Set(["a"]))).toBe(false);
    expect(canSavePreferences(blocking, new Set(["a", "b"]))).toBe(true);
  });
});
