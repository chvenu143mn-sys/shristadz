import { describe, expect, it } from "vitest";
import { isAppBusy, setAppBusy } from "@/lib/app-busy";
import { shouldApplyUpdateNow } from "@/components/pwa/AppUpdater";

describe("app-busy ref counter", () => {
  it("starts idle", () => {
    expect(isAppBusy()).toBe(false);
  });

  it("stays busy while any task holds it", () => {
    setAppBusy(true);
    setAppBusy(true);
    expect(isAppBusy()).toBe(true);
    setAppBusy(false);
    expect(isAppBusy()).toBe(true);
    setAppBusy(false);
    expect(isAppBusy()).toBe(false);
  });

  it("never goes negative", () => {
    setAppBusy(false);
    setAppBusy(false);
    expect(isAppBusy()).toBe(false);
    setAppBusy(true);
    expect(isAppBusy()).toBe(true);
    setAppBusy(false);
    expect(isAppBusy()).toBe(false);
  });
});

describe("shouldApplyUpdateNow", () => {
  it("reloads only when hidden and idle", () => {
    expect(shouldApplyUpdateNow(true, false)).toBe(true);
  });

  it("defers while the tab is visible, even when idle", () => {
    expect(shouldApplyUpdateNow(false, false)).toBe(false);
  });

  it("defers while busy, even when hidden", () => {
    expect(shouldApplyUpdateNow(true, true)).toBe(false);
  });

  it("defers while visible and busy", () => {
    expect(shouldApplyUpdateNow(false, true)).toBe(false);
  });
});
