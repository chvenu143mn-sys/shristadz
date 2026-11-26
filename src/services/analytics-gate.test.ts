import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const init = vi.fn();
const optIn = vi.fn();
const optOut = vi.fn();
const setConfig = vi.fn();
const startRecording = vi.fn();

vi.mock("posthog-js", () => ({
  default: {
    init,
    opt_in_capturing: optIn,
    opt_out_capturing: optOut,
    set_config: setConfig,
    startSessionRecording: startRecording,
    capture: vi.fn(),
    identify: vi.fn(),
    reset: vi.fn(),
  },
}));

import { applyAnalyticsConsent } from "./analytics";
import { setConsentState } from "@/lib/consent-client";

function decline(purpose: "ANALYTICS" | "OPTIONAL_TRACKING") {
  setConsentState(purpose, "declined", { timestamp: new Date().toISOString(), policyVersion: null });
}

function grant(purpose: "ANALYTICS" | "OPTIONAL_TRACKING") {
  setConsentState(purpose, "granted", { timestamp: new Date().toISOString(), policyVersion: null });
}

describe("applyAnalyticsConsent never loads PostHog before a grant", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    vi.clearAllMocks();
    delete (window as { clarity?: unknown }).clarity;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("does nothing while consent is unknown", async () => {
    await applyAnalyticsConsent();
    expect(init).not.toHaveBeenCalled();
  });

  it("does not load PostHog when ANALYTICS is declined", async () => {
    decline("ANALYTICS");
    decline("OPTIONAL_TRACKING");
    await applyAnalyticsConsent();
    expect(init).not.toHaveBeenCalled();
    expect(optIn).not.toHaveBeenCalled();
  });

  it("loads and opts in only after an explicit grant", async () => {
    grant("ANALYTICS");
    grant("OPTIONAL_TRACKING");
    await applyAnalyticsConsent();
    expect(init).toHaveBeenCalledTimes(1);
    expect(optIn).toHaveBeenCalled();
    expect(startRecording).toHaveBeenCalled();
  });

  it("never starts replay when analytics is granted alone", async () => {
    grant("ANALYTICS");
    decline("OPTIONAL_TRACKING");
    await applyAnalyticsConsent();
    expect(optIn).toHaveBeenCalled();
    expect(startRecording).not.toHaveBeenCalled();
    expect(setConfig).toHaveBeenCalledWith({ disable_session_recording: true });
  });
});
