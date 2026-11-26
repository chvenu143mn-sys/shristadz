"use client";

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  CONSENT_PURPOSES,
  getConsentRecord,
  getConsentState,
  setConsentState,
  snapshotConsent,
  subscribeConsent,
  type ConsentPurpose,
  type ConsentState,
} from "@/lib/consent-client";
import { ConsentContext, type ConsentContextValue } from "@/providers/consent-context";
import { hasSessionCookie } from "@/lib/flow/client-role";
import type { LegalPendingNotification, LegalPendingRequirement } from "@/lib/legal";
import type { LegalStatusDoc } from "@/features/legal/consent-gate";
import { PreferencesDialog } from "@/features/legal/PreferencesDialog";
import { DeclinedContractBanner } from "@/features/legal/DeclinedContractBanner";
import { AnalyticsTracker } from "@/components/AnalyticsTracker";
import { applyAnalyticsConsent, shouldEnableReplay } from "@/services/analytics";

export type StatusPayload = {
  status: {
    documents: LegalStatusDoc[];
    pendingRequirements: LegalPendingRequirement[];
    pendingNotifications: LegalPendingNotification[];
    hasBlockingReacceptance: boolean;
    hasDeclinedRequiredContract: boolean;
  } | null;
};

let statusInflight: Promise<StatusPayload> | null = null;

function requestLegalStatus(): Promise<StatusPayload> {
  if (!statusInflight) {
    statusInflight = (async () => {
      try {
        const res = await fetch("/api/legal/status", { credentials: "include" });
        if (res.status !== 200) return { status: null };
        const json = (await res.json().catch(() => null)) as StatusPayload | null;
        return { status: json?.status ?? null };
      } catch {
        return { status: null };
      }
    })().finally(() => {
      statusInflight = null;
    });
  }
  return statusInflight;
}

// Best-effort persistence: guests get a 401 (their choice lives locally),
// logged-in users land in user_consents. One retry covers the login race
// (session cookie not yet set on the first attempt) and transient blips.
// Resolves true only when the server confirms the write (2xx).
async function persist(
  purpose: ConsentPurpose | ConsentPurpose[],
  grant: boolean,
  attempt = 0
): Promise<boolean> {
  const action = grant ? "grant" : "withdraw";
  const payload = Array.isArray(purpose) ? { purposes: purpose, action } : { purpose, action };
  const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
  try {
    const res = await fetch("/api/legal/consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      // Retry only server-side/transient failures (5xx). 4xx (e.g. guest
      // 401) is definitive — retrying adds latency without changing the
      // outcome.
      if (attempt === 0 && res.status >= 500) {
        await delay(2000);
        return persist(purpose, grant, 1);
      }
      return false;
    }
    return true;
  } catch {
    if (attempt === 0) {
      await delay(2000);
      return persist(purpose, grant, 1);
    }
    return false;
  }
}

/**
 * Resolve the authoritative cookie/tracking policy version for stamping guest
 * decisions. Only a PUBLISHED, in-effect version qualifies; DRAFT/IN_REVIEW
 * documents report null (we never fabricate a version).
 */
function resolveCookiePolicyVersion(documents: LegalStatusDoc[] | null | undefined): string | null {
  if (!Array.isArray(documents)) return null;
  const doc = documents.find((d) => d.slug === "cookie-tracking-policy");
  return doc?.latestVersion ?? null;
}

function isoNow(): string {
  return new Date().toISOString();
}

export function ConsentProvider({ children }: { children: React.ReactNode }) {
  const [states, setStates] = useState<Record<ConsentPurpose, ConsentState>>(() => snapshotConsent());
  const [legalStatus, setLegalStatus] = useState<StatusPayload | undefined>(undefined);
  const [isMinor, setIsMinor] = useState(false);
  const persistPromises = useRef<Promise<boolean>[]>([]);

  const schedulePersist = useCallback((purpose: ConsentPurpose | ConsentPurpose[], grant: boolean) => {
    persistPromises.current.push(persist(purpose, grant));
  }, []);

  const trackPersist = useCallback((promise: Promise<boolean>) => {
    persistPromises.current.push(promise);
  }, []);

  /** Resolve the outcome of all pending server writes. True = server confirmed. */
  const awaitServerPersist = useCallback(async (): Promise<boolean> => {
    const pending = persistPromises.current;
    persistPromises.current = [];
    if (pending.length === 0) return true;
    const results = await Promise.all(pending);
    return results.every(Boolean);
  }, []);

  /**
   * Attempt a server write explicitly (used when local persistence failed so the
   * UI can report the true outcome). Returns true only on a confirmed 2xx.
   */
  const persistServer = useCallback(
    (purpose: ConsentPurpose | ConsentPurpose[], grant: boolean): Promise<boolean> =>
      persist(purpose, grant),
    []
  );

  useEffect(() => {
    void applyAnalyticsConsent();
    const unsubscribe = subscribeConsent(() => {
      setStates(snapshotConsent());
      void applyAnalyticsConsent();
    });
    // Other tabs writing consent re-sync this one (storage events fire cross-tab).
    const onStorage = (event: StorageEvent) => {
      if (event.key && event.key.startsWith("getnayi-consent:")) setStates(snapshotConsent());
    };
    window.addEventListener("storage", onStorage);
    return () => {
      unsubscribe();
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  // India DPDP child gate: accounts under 18 never get analytics/session
  // replay — force both purposes to declined and expose isMinor so the UI can
  // lock the toggles. Runs once per mount (no-store to bypass the me cache).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/me", { cache: "no-store", credentials: "same-origin" });
        if (!res.ok) return;
        const me = (await res.json().catch(() => null)) as { id?: string; isMinor?: boolean } | null;
        if (cancelled || !me?.id) return;
        if (me.isMinor === true) {
          for (const purpose of CONSENT_PURPOSES) {
            if (snapshotConsent()[purpose] !== "declined") {
              setConsentState(purpose, "declined", { timestamp: isoNow(), policyVersion: null });
            }
          }
          setIsMinor(true);
        }
      } catch {
        // Offline / transient — local state stands; the next mount retries.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Server truth (user_consents rows) wins for logged-in users, so a withdrawal
  // made on another device is honored here too; local guest grants are mirrored
  // up so they survive login. 401 = guest, keep local state.
  useEffect(() => {
    let cancelled = false;
    const hasSession = hasSessionCookie();
    // Runtime env read (NOT a module const): tests stub this env per-test, and
    // a frozen module value decided the whole sync path at import time.
    const analyticsEnabledNow = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY);
    const consentSync =
      hasSession && analyticsEnabledNow
        ? (async () => {
          try {
            const res = await fetch("/api/legal/consent", { cache: "no-store" });
            if (res.status !== 200) return;
            const json = await res.json().catch(() => null);
            const rows: Array<{ purpose: string; status: string; updated_at?: string | null }> = Array.isArray(json?.data)
              ? json.data
              : [];
            if (cancelled) return;
            const byPurpose = new Map(rows.map((row) => [row.purpose, row]));
            // A non-empty row list means this user has a consent record on
            // file — the withdraw path stores absence-equivalent state, so an
            // unrecorded purpose after that is the explicit opt-out default,
            // NOT "never asked". An empty record (never touched consent) stays
            // undecided so the dialog still shows.
            const hasRecord = rows.length > 0;
            for (const purpose of CONSENT_PURPOSES) {
              const row = byPurpose.get(purpose);
              const status = row?.status;
              if (status === "GRANTED" || status === "WITHDRAWN" || status === "DENIED") {
                const serverState: ConsentState = status === "GRANTED" ? "granted" : "declined";
                const local = getConsentRecord(purpose);
                // Timestamp-aware merge: never let a stale server record
                // overwrite a newer local decision (and vice versa). When the
                // server row carries no usable timestamp (legacy rows), the
                // server remains authoritative — the pre-timestamp behavior.
                const serverTime = row?.updated_at ? Date.parse(row.updated_at) : NaN;
                const localTime = local.timestamp ? Date.parse(local.timestamp) : NaN;
                const serverNewer =
                  Number.isNaN(serverTime)
                    ? true
                    : Number.isNaN(localTime) || serverTime >= localTime;
                if (serverNewer) {
                  setConsentState(purpose, serverState, { timestamp: row?.updated_at ?? undefined, policyVersion: null });
                } else {
                  persist(purpose, local.state === "granted");
                }
              } else if (getLocalGranted(purpose)) {
                persist(purpose, true);
              } else if (hasRecord) {
                setConsentState(purpose, "declined");
              }
            }
          } catch {
            // Offline / transient failure — local state stands.
          }
        })()
        : Promise.resolve();
    const statusSync = hasSession
      ? requestLegalStatus().then((payload) => {
          if (!cancelled) setLegalStatus(payload);
        })
      : Promise.resolve().then(() => {
          if (!cancelled) setLegalStatus({ status: null });
        });
    void Promise.all([consentSync, statusSync]);
    return () => {
      cancelled = true;
    };
  }, []);

  const policyVersion = useMemo(
    () => resolveCookiePolicyVersion(legalStatus?.status?.documents),
    [legalStatus]
  );

  /**
   * Local mirror only — NEVER the source of truth. Callers must persist the
   * server first (`POST /api/legal/consent` or `persistServer`) and use this
   * after the server confirms, so a reload reflects the decision. The dialog
   * and settings page both follow this order; `decide`/`setPurpose` are the
   * local-first variants that schedule their own server write.
   */
  const syncLocal = useCallback((purpose: ConsentPurpose, grant: boolean, timestamp?: string): boolean => {
    // Minors can never grant tracking.
    if (isMinor && grant) return true;
    const next: ConsentState = grant ? "granted" : "declined";
    if (snapshotConsent()[purpose] === next) return true;
    // Listener reacts: re-render + applyAnalyticsConsent() SDK gating.
    return setConsentState(purpose, next, {
      timestamp: timestamp ?? isoNow(),
      policyVersion,
    });
  }, [policyVersion, isMinor]);

  const setPurpose = useCallback(
    (purpose: ConsentPurpose, grant: boolean): boolean => {
      // Minors can never grant tracking.
      if (isMinor && grant) return true;
      // Defense in depth: Replay cannot be granted without Analytics.
      if (purpose === "OPTIONAL_TRACKING" && grant) {
        grant = shouldEnableReplay(getConsentState("ANALYTICS"), "granted");
      }
      const next: ConsentState = grant ? "granted" : "declined";
      if (snapshotConsent()[purpose] === next) return true;
      const ok = setConsentState(purpose, next, { timestamp: isoNow(), policyVersion });
      if (ok) schedulePersist(purpose, grant);
      return ok;
    },
    [policyVersion, schedulePersist, isMinor]
  );

  const decide = useCallback((grant: boolean): boolean => {
    // Minors can never grant tracking.
    if (isMinor && grant) return true;
    const next: ConsentState = grant ? "granted" : "declined";
    const changed = CONSENT_PURPOSES.filter((purpose) => snapshotConsent()[purpose] !== next);
    if (changed.length === 0) return true;
    let allOk = true;
    for (const purpose of changed) {
      const ok = setConsentState(purpose, next, { timestamp: isoNow(), policyVersion });
      if (!ok) allOk = false;
    }
    if (allOk) schedulePersist(changed, grant);
    return allOk;
  }, [policyVersion, schedulePersist, isMinor]);



  const value = useMemo<ConsentContextValue & { legalStatus: StatusPayload | undefined }>(
    () => ({ states, isMinor, policyVersion, decide, setPurpose, syncLocal, awaitServerPersist, persistServer, trackPersist, legalStatus }),
    [states, isMinor, policyVersion, decide, setPurpose, syncLocal, awaitServerPersist, persistServer, trackPersist, legalStatus]
  );

  return (
    <ConsentContext.Provider value={value}>
      {children}
      <PreferencesDialog />
      <DeclinedContractBanner />
      <AnalyticsTracker />
    </ConsentContext.Provider>
  );
}

export function useLegalStatus(): StatusPayload | undefined {
  const ctx = useContext(ConsentContext) as
    | (ConsentContextValue & { legalStatus?: StatusPayload })
    | null;
  return ctx?.legalStatus;
}

function getLocalGranted(purpose: ConsentPurpose): boolean {
  return snapshotConsent()[purpose] === "granted";
}
