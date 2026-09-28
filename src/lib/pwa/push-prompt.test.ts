import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  PUSH_DISMISS_KEY,
  PUSH_DISMISS_TTL_MS,
  shouldShowPushPrompt,
  wasRecentlyPushDismissed,
  recordPushPromptDismissed,
  type PushPromptInput,
} from "./push-prompt";

const eligible: PushPromptInput = {
  signedIn: true,
  supported: true,
  permission: "default",
  subscribed: false,
  engaged: true,
  dismissedRecently: false,
  installSheetVisible: false,
};

describe("shouldShowPushPrompt", () => {
  it("shows when engaged, signed in, prompted and nothing else blocks", () => {
    expect(shouldShowPushPrompt(eligible)).toBe(true);
  });

  it("never shows for signed-out visitors (subscribe API requires auth)", () => {
    expect(shouldShowPushPrompt({ ...eligible, signedIn: false })).toBe(false);
  });

  it("never shows when push is unsupported", () => {
    expect(shouldShowPushPrompt({ ...eligible, supported: false })).toBe(false);
  });

  it("never shows when permission is already granted", () => {
    expect(shouldShowPushPrompt({ ...eligible, permission: "granted" })).toBe(false);
  });

  it("never shows when permission was denied (browser remembers anyway)", () => {
    expect(shouldShowPushPrompt({ ...eligible, permission: "denied" })).toBe(false);
  });

  it("never shows when already subscribed", () => {
    expect(shouldShowPushPrompt({ ...eligible, subscribed: true })).toBe(false);
  });

  it("never shows before engagement (3 videos watched or first like)", () => {
    expect(shouldShowPushPrompt({ ...eligible, engaged: false })).toBe(false);
  });

  it("stays away while a recent dismissal is inside the 7-day TTL", () => {
    expect(shouldShowPushPrompt({ ...eligible, dismissedRecently: true })).toBe(false);
  });

  it("waits while the install sheet is open (install prompt goes first)", () => {
    expect(shouldShowPushPrompt({ ...eligible, installSheetVisible: true })).toBe(false);
  });
});

describe("dismissal TTL", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-28T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it("no dismissal recorded → not recently dismissed", () => {
    expect(wasRecentlyPushDismissed()).toBe(false);
  });

  it("dismiss just now → recently dismissed", () => {
    recordPushPromptDismissed();
    expect(wasRecentlyPushDismissed()).toBe(true);
  });

  it("dismissal older than the TTL → eligible again", () => {
    recordPushPromptDismissed();
    vi.setSystemTime(Date.now() + PUSH_DISMISS_TTL_MS + 1);
    expect(wasRecentlyPushDismissed()).toBe(false);
  });

  it("stores the dismissal under the documented key", () => {
    recordPushPromptDismissed();
    expect(localStorage.getItem(PUSH_DISMISS_KEY)).not.toBeNull();
  });
});
