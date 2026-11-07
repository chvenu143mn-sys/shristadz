// Browser-side data-consent store  -  the always-available local mirror that also
// covers guests (server `user_consents` rows only exist for logged-in users).
// Absent = declined (opt-out default): nothing reaches PostHog until an explicit
// grant exists. The provider merges server truth in on load.
//
// Storage format (per purpose):
//   - Legacy (pre 2026-11): bare strings "granted" | "declined"
//   - Current: JSON { state, timestamp, policyVersion }
// Reading accepts both; legacy values are lazily upgraded in place without
// changing their meaning. Invalid/unknown data is treated as undecided, never
// as granted.

export type ConsentPurpose = "ANALYTICS" | "OPTIONAL_TRACKING";
export type ConsentState = "unknown" | "granted" | "declined";

export type ConsentRecord = {
  state: ConsentState;
  /** ISO-8601 decision time; null for legacy/implicit records. */
  timestamp: string | null;
  /** Cookie/tracking policy version shown at decision time; null when no
   * published policy exists (never fabricated). */
  policyVersion: string | null;
};

export const CONSENT_PURPOSES: ConsentPurpose[] = ["ANALYTICS", "OPTIONAL_TRACKING"];

const KEY_PREFIX = "getnayi-consent:";

const VALID_STATES: readonly string[] = ["granted", "declined"];

type Listener = (purpose: ConsentPurpose, state: ConsentState) => void;
const listeners = new Set<Listener>();

function parseRecord(raw: string | null): ConsentRecord {
  if (raw === null) return { state: "unknown", timestamp: null, policyVersion: null };
  // Legacy bare-string values (pre-structured format).
  if (raw === "granted" || raw === "declined") {
    return { state: raw, timestamp: null, policyVersion: null };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return { state: "unknown", timestamp: null, policyVersion: null };
    }
    const { state, timestamp, policyVersion } = parsed as Record<string, unknown>;
    if (typeof state !== "string" || !VALID_STATES.includes(state)) {
      return { state: "unknown", timestamp: null, policyVersion: null };
    }
    return {
      state: state as ConsentState,
      timestamp: typeof timestamp === "string" ? timestamp : null,
      policyVersion: typeof policyVersion === "string" ? policyVersion : null,
    };
  } catch {
    return { state: "unknown", timestamp: null, policyVersion: null };
  }
}

function writeRecord(purpose: ConsentPurpose, record: ConsentRecord): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (record.state === "unknown") {
      window.localStorage.removeItem(KEY_PREFIX + purpose);
    } else {
      window.localStorage.setItem(
        KEY_PREFIX + purpose,
        JSON.stringify({
          state: record.state,
          timestamp: record.timestamp,
          policyVersion: record.policyVersion,
        })
      );
    }
    return true;
  } catch {
    // Storage blocked (SecurityError, QuotaExceededError, private mode). Callers
    // keep fail-closed behavior: in-session listeners still fire so the UI stays
    // truthful, but nothing is persisted. Returns false so callers can tell the
    // user their choice will not survive this session.
    return false;
  }
}

export function getConsentRecord(purpose: ConsentPurpose): ConsentRecord {
  if (typeof window === "undefined") return { state: "unknown", timestamp: null, policyVersion: null };
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY_PREFIX + purpose);
  } catch {
    return { state: "unknown", timestamp: null, policyVersion: null };
  }
  const record = parseRecord(raw);
  // Lazy upgrade of legacy bare-string values (pre-structured format) to JSON.
  // Safe: the state is preserved verbatim, so a legacy decline never becomes a
  // grant and an unknown never becomes a decision.
  if (record.state !== "unknown" && raw !== null && !raw.startsWith("{")) {
    writeRecord(purpose, record);
  }
  return record;
}

export function getConsentState(purpose: ConsentPurpose): ConsentState {
  return getConsentRecord(purpose).state;
}

export function snapshotConsent(): Record<ConsentPurpose, ConsentState> {
  return {
    ANALYTICS: getConsentState("ANALYTICS"),
    OPTIONAL_TRACKING: getConsentState("OPTIONAL_TRACKING"),
  };
}

export function snapshotConsentRecords(): Record<ConsentPurpose, ConsentRecord> {
  return {
    ANALYTICS: getConsentRecord("ANALYTICS"),
    OPTIONAL_TRACKING: getConsentRecord("OPTIONAL_TRACKING"),
  };
}

/**
 * Persist an explicit user decision. `timestamp`/`policyVersion` default to
 * null (legacy-style records) unless the caller supplies them; the provider
 * passes the real decision time and the currently published cookie-policy
 * version. Returns true when storage accepted the write.
 */
export function setConsentState(
  purpose: ConsentPurpose,
  state: ConsentState,
  meta: { timestamp?: string; policyVersion?: string | null } = {}
): boolean {
  if (typeof window === "undefined") return false;
  const record: ConsentRecord = {
    state,
    timestamp: meta.timestamp ?? null,
    policyVersion: meta.policyVersion ?? null,
  };
  const ok = writeRecord(purpose, record);
  listeners.forEach((listener) => listener(purpose, state));
  return ok;
}

export function subscribeConsent(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
