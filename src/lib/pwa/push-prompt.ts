"use client";

export const PUSH_DISMISS_KEY = "getnayi-push-dismissed-at";
export const PUSH_DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const PUSH_SHEET_OPENED_EVENT = "getnayi:sheet-opened";
export const PUSH_SHEET_RESOLVED_EVENT = "getnayi:sheet-resolved";
export const PUSH_SHEET_SELECTOR = '[aria-label="Install Getnayi"]';

export type PushPromptInput = {
  signedIn: boolean;
  supported: boolean;
  permission: NotificationPermission | "unsupported";
  subscribed: boolean;
  engaged: boolean;
  dismissedRecently: boolean;
  installSheetVisible: boolean;
};

export function shouldShowPushPrompt(input: PushPromptInput): boolean {
  if (!input.signedIn || !input.supported) return false;
  if (input.permission !== "default") return false;
  if (input.subscribed) return false;
  if (!input.engaged) return false;
  if (input.dismissedRecently) return false;
  if (input.installSheetVisible) return false;
  return true;
}

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function wasRecentlyPushDismissed(): boolean {
  if (typeof window === "undefined") return false;
  const raw = safeGet(PUSH_DISMISS_KEY);
  if (!raw) return false;
  return Date.now() - Number(raw) < PUSH_DISMISS_TTL_MS;
}

export function recordPushPromptDismissed() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PUSH_DISMISS_KEY, String(Date.now()));
  } catch {
    // Without storage we accept that the push prompt may be shown again.
  }
}
