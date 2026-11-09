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
  status: "NOT_ACCEPTED",
  ...over,
});

const base = {
  armed: true,
  dismissed: false,
  pathname: "/feed",
  analyticsEnabled: true,
  trackingDecided: false,
  blockingCount: 0,
  policyUpdatePending: false,
  stateResolved: true,
};

describe("partitionLegalDocs", () => {
  it("routes never-accepted required documents to blocking", () => {
    const { blocking, optional, accepted } = partitionLegalDocs([doc()]);
    expect(blocking).toHaveLength(1);
    expect(blocking[0]).toEqual({
      documentId: "doc-1",
      slug: "terms-of-service",
      title: "Terms of Service",
      latestVersionId: "ver-1",
    });
    expect(optional).toHaveLength(0);
    expect(accepted).toHaveLength(0);
  });

  it("routes never-accepted optional documents to optional", () => {
    const { blocking, optional } = partitionLegalDocs([doc({ isRequired: false })]);
    expect(blocking).toHaveLength(0);
    expect(optional).toHaveLength(1);
  });

  it("routes CURRENT documents to accepted", () => {
    const { accepted } = partitionLegalDocs([doc({ status: "CURRENT" })]);
    expect(accepted).toEqual([{ slug: "terms-of-service", title: "Terms of Service", version: "1.0" }]);
  });

  it("drops REACCEPTANCE_REQUIRED, NOT_APPLICABLE and unpublished documents", () => {
    const { blocking, optional, accepted } = partitionLegalDocs([
      doc({ documentId: "a", status: "REACCEPTANCE_REQUIRED" }),
      doc({ documentId: "b", status: "NOT_APPLICABLE" }),
      doc({ documentId: "c", latestVersionId: null }),
    ]);
    expect(blocking).toHaveLength(0);
    expect(optional).toHaveLength(0);
    expect(accepted).toHaveLength(0);
  });

  it("tolerates null/undefined input", () => {
    expect(partitionLegalDocs(null)).toEqual({ blocking: [], optional: [], accepted: [], rejected: [] });
    expect(partitionLegalDocs(undefined)).toEqual({ blocking: [], optional: [], accepted: [], rejected: [] });
  });

  it("keeps rejected required documents on the accept-wall and records the rejection", () => {
    const { blocking, rejected } = partitionLegalDocs([doc({ status: "REJECTED" })]);
    expect(blocking).toHaveLength(1);
    expect(blocking[0]).toEqual({
      documentId: "doc-1",
      slug: "terms-of-service",
      title: "Terms of Service",
      latestVersionId: "ver-1",
      rejected: true,
    });
    expect(rejected).toEqual([{ slug: "terms-of-service", title: "Terms of Service", version: "1.0" }]);
  });

  it("moves rejected optional documents out of the ask list", () => {
    const { blocking, optional, rejected } = partitionLegalDocs([
      doc({ documentId: "a", isRequired: false, status: "REJECTED" }),
    ]);
    expect(blocking).toHaveLength(0);
    expect(optional).toHaveLength(0);
    expect(rejected).toHaveLength(1);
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

  it("shows for blocking documents even without the analytics key or undecided tracking", () => {
    expect(
      shouldShowPreferences({ ...base, analyticsEnabled: false, trackingDecided: true, blockingCount: 2 })
    ).toBe(true);
  });

  it("hides while a blocking policy update is pending", () => {
    expect(shouldShowPreferences({ ...base, policyUpdatePending: true })).toBe(false);
  });

  it("never shows when there is nothing to decide", () => {
    expect(
      shouldShowPreferences({ ...base, analyticsEnabled: false, trackingDecided: false, blockingCount: 0 })
    ).toBe(false);
  });

  it("stays hidden while the first server status sync has not finished", () => {
    // Decision truth (granted/declined, pending policies) only becomes known
    // once /api/legal/status + /api/legal/consent resolve; showing the dialog
    // before that flashed it over decided users on every page load.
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
  const blocking = partitionLegalDocs([doc({ documentId: "a" }), doc({ documentId: "b" })]).blocking;

  it("allows saving with no blocking documents", () => {
    expect(canSavePreferences([], new Set())).toBe(true);
  });

  it("blocks save until every blocking document is ticked", () => {
    expect(canSavePreferences(blocking, new Set())).toBe(false);
    expect(canSavePreferences(blocking, new Set(["a"]))).toBe(false);
    expect(canSavePreferences(blocking, new Set(["a", "b"]))).toBe(true);
  });
});
