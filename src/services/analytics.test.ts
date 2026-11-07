import { describe, expect, it } from "vitest";
import {
  CLARITY_DENIED,
  CLARITY_GRANTED,
  POSTHOG_INIT_PRIVACY,
  shouldEnableReplay,
} from "./analytics";

describe("analytics privacy invariants", () => {
  it("keeps PostHog under explicit masking and capture-off (no autocapture/pageview)", () => {
    expect(POSTHOG_INIT_PRIVACY.autocapture).toBe(false);
    expect(POSTHOG_INIT_PRIVACY.capture_pageview).toBe(false);
    expect(POSTHOG_INIT_PRIVACY.capture_pageleave).toBe(false);
    expect(POSTHOG_INIT_PRIVACY.disable_session_recording).toBe(true);
    expect(POSTHOG_INIT_PRIVACY.mask_all_text).toBe(true);
    expect(POSTHOG_INIT_PRIVACY.mask_all_element_attributes).toBe(true);
  });

  it("never grants advertising storage to Clarity, even on the analytics grant", () => {
    expect(CLARITY_GRANTED.ad_Storage).toBe("denied");
    expect(CLARITY_GRANTED.analytics_Storage).toBe("granted");
    expect(CLARITY_DENIED).toEqual({ ad_Storage: "denied", analytics_Storage: "denied" });
  });

  it("session replay requires BOTH analytics and replay consent, independently", () => {
    expect(shouldEnableReplay("unknown", "unknown")).toBe(false);
    expect(shouldEnableReplay("granted", "unknown")).toBe(false); // analytics alone ≠ replay
    expect(shouldEnableReplay("granted", "declined")).toBe(false);
    expect(shouldEnableReplay("declined", "granted")).toBe(false);
    expect(shouldEnableReplay("unknown", "granted")).toBe(false);
    expect(shouldEnableReplay("granted", "granted")).toBe(true);
  });
});
