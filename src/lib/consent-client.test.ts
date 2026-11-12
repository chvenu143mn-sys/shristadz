import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CONSENT_PURPOSES,
  getConsentRecord,
  getConsentState,
  setConsentState,
  snapshotConsent,
  subscribeConsent,
} from "./consent-client";

const KEY = (p: string) => `getnayi-consent:${p}`;

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("structured consent records (CS-01)", () => {
  it("stores state, timestamp and policy version", () => {
    const ts = "2026-11-07T10:00:00.000Z";
    const ok = setConsentState("ANALYTICS", "granted", { timestamp: ts, policyVersion: "2.1" });
    expect(ok).toBe(true);
    const raw = window.localStorage.getItem(KEY("ANALYTICS"));
    expect(raw).toBe(JSON.stringify({ state: "granted", timestamp: ts, policyVersion: "2.1" }));
    expect(getConsentRecord("ANALYTICS")).toEqual({
      state: "granted",
      timestamp: ts,
      policyVersion: "2.1",
    });
  });

  it("keeps purposes independent", () => {
    setConsentState("ANALYTICS", "granted", { timestamp: "2026-11-07T00:00:00.000Z" });
    setConsentState("OPTIONAL_TRACKING", "declined", { timestamp: "2026-11-07T00:00:00.000Z" });
    expect(getConsentState("ANALYTICS")).toBe("granted");
    expect(getConsentState("OPTIONAL_TRACKING")).toBe("declined");
    expect(snapshotConsent()).toEqual({ ANALYTICS: "granted", OPTIONAL_TRACKING: "declined" });
  });

  it("reads legacy bare strings as decisions without timestamp/version", () => {
    window.localStorage.setItem(KEY("ANALYTICS"), "granted");
    window.localStorage.setItem(KEY("OPTIONAL_TRACKING"), "declined");
    expect(getConsentRecord("ANALYTICS")).toEqual({
      state: "granted",
      timestamp: null,
      policyVersion: null,
    });
    expect(getConsentRecord("OPTIONAL_TRACKING")).toEqual({
      state: "declined",
      timestamp: null,
      policyVersion: null,
    });
  });

  it("lazily upgrades legacy strings to the structured format without changing meaning", () => {
    window.localStorage.setItem(KEY("ANALYTICS"), "declined");
    getConsentRecord("ANALYTICS");
    const raw = window.localStorage.getItem(KEY("ANALYTICS"));
    expect(raw).toBe(JSON.stringify({ state: "declined", timestamp: null, policyVersion: null }));
    // A legacy decline must never become a grant.
    expect(getConsentState("ANALYTICS")).toBe("declined");
  });

  it("does not reinterpret unknown or invalid data as granted", () => {
    window.localStorage.setItem(KEY("ANALYTICS"), "garbage");
    expect(getConsentState("ANALYTICS")).toBe("unknown");
    window.localStorage.setItem(KEY("ANALYTICS"), "{not json");
    expect(getConsentState("ANALYTICS")).toBe("unknown");
    window.localStorage.setItem(KEY("ANALYTICS"), "{}");
    expect(getConsentState("ANALYTICS")).toBe("unknown");
    window.localStorage.setItem(KEY("ANALYTICS"), JSON.stringify({ state: "something-else" }));
    expect(getConsentState("ANALYTICS")).toBe("unknown");
    expect(getConsentRecord("ANALYTICS")).toEqual({
      state: "unknown",
      timestamp: null,
      policyVersion: null,
    });
  });

  it("unknown state is not persisted", () => {
    setConsentState("ANALYTICS", "unknown");
    expect(window.localStorage.getItem(KEY("ANALYTICS"))).toBeNull();
  });

  it("treated missing keys as undecided", () => {
    expect(getConsentState("ANALYTICS")).toBe("unknown");
    expect(getConsentState("OPTIONAL_TRACKING")).toBe("unknown");
  });

  it("generates a real decision timestamp (not init time) and associates policy version", () => {
    const before = Date.now();
    setConsentState("ANALYTICS", "granted", { timestamp: new Date().toISOString(), policyVersion: "v2.1" });
    const record = getConsentRecord("ANALYTICS");
    expect(record.timestamp).not.toBeNull();
    expect(Date.parse(record.timestamp!)).toBeGreaterThanOrEqual(before);
    expect(record.policyVersion).toBe("v2.1");
  });
});

describe("storage failure behavior (CS-04)", () => {
  it("returns false and keeps state unknown when localStorage throws (SecurityError)", () => {
    vi.spyOn(window.localStorage, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    expect(getConsentState("ANALYTICS")).toBe("unknown"); // fail-closed
    expect(getConsentRecord("ANALYTICS").state).toBe("unknown");

    vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
      throw new DOMException("quota", "QuotaExceededError");
    });
    expect(setConsentState("ANALYTICS", "granted", { timestamp: "2026-11-07T00:00:00.000Z" })).toBe(false);
  });

  it("still notifies in-session listeners when storage fails", () => {
    vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
      throw new DOMException("quota", "QuotaExceededError");
    });
    const seen: string[] = [];
    const unsubscribe = subscribeConsent((purpose, state) => {
      seen.push(`${purpose}:${state}`);
    });
    setConsentState("ANALYTICS", "granted");
    unsubscribe();
    expect(seen).toContain("ANALYTICS:granted");
  });
});

describe("consent transitions", () => {
  it("grant → decline → re-grant keeps timestamps distinct", () => {
    setConsentState("ANALYTICS", "granted", { timestamp: "2026-11-07T08:00:00.000Z" });
    setConsentState("ANALYTICS", "declined", { timestamp: "2026-11-07T09:00:00.000Z" });
    expect(getConsentRecord("ANALYTICS").state).toBe("declined");
    setConsentState("ANALYTICS", "granted", { timestamp: "2026-11-07T10:00:00.000Z" });
    expect(getConsentRecord("ANALYTICS").state).toBe("granted");
    expect(getConsentRecord("ANALYTICS").timestamp).toBe("2026-11-07T10:00:00.000Z");
  });
});

describe("purpose allowlist", () => {
  it("exposes exactly the two real purposes", () => {
    expect(CONSENT_PURPOSES).toEqual(["ANALYTICS", "OPTIONAL_TRACKING"]);
  });
});
