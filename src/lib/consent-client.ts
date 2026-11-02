// Browser-side data-consent store  -  the always-available local mirror that also
// covers guests (server `user_consents` rows only exist for logged-in users).
// Absent = declined (opt-out default): nothing reaches PostHog until an explicit
// grant exists. The provider merges server truth in on load.

export type ConsentPurpose = "ANALYTICS" | "OPTIONAL_TRACKING";
export type ConsentState = "unknown" | "granted" | "declined";

export const CONSENT_PURPOSES: ConsentPurpose[] = ["ANALYTICS", "OPTIONAL_TRACKING"];

const KEY_PREFIX = "getnayi-consent:";

type Listener = (purpose: ConsentPurpose, state: ConsentState) => void;
const listeners = new Set<Listener>();

export function getConsentState(purpose: ConsentPurpose): ConsentState {
  if (typeof window === "undefined") return "unknown";
  try {
    const raw = window.localStorage.getItem(KEY_PREFIX + purpose);
    if (raw === "granted") return "granted";
    if (raw === "declined") return "declined";
  } catch {
    // Private-mode / storage-blocked browsers stay at the safe default.
  }
  return "unknown";
}

export function snapshotConsent(): Record<ConsentPurpose, ConsentState> {
  return {
    ANALYTICS: getConsentState("ANALYTICS"),
    OPTIONAL_TRACKING: getConsentState("OPTIONAL_TRACKING"),
  };
}

export function setConsentState(purpose: ConsentPurpose, state: ConsentState): void {
  if (typeof window === "undefined") return;
  try {
    if (state === "unknown") window.localStorage.removeItem(KEY_PREFIX + purpose);
    else window.localStorage.setItem(KEY_PREFIX + purpose, state);
  } catch {
    // Storage blocked  -  listeners still fire so the UI stays truthful in-session.
  }
  listeners.forEach((listener) => listener(purpose, state));
}

export function subscribeConsent(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
