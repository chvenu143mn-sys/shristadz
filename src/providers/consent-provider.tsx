"use client";

import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  CONSENT_PURPOSES,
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
import { AnalyticsTracker } from "@/components/AnalyticsTracker";
import { applyAnalyticsConsent } from "@/services/analytics";

export type StatusPayload = {
  status: {
    documents: LegalStatusDoc[];
    pendingRequirements: LegalPendingRequirement[];
    pendingNotifications: LegalPendingNotification[];
    hasBlockingReacceptance: boolean;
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
// Never throws, never blocks the UI.
function persist(purpose: ConsentPurpose | ConsentPurpose[], grant: boolean, attempt = 0): void {
  const action = grant ? "grant" : "withdraw";
  const payload = Array.isArray(purpose) ? { purposes: purpose, action } : { purpose, action };
  void fetch("/api/legal/consent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
    .then((res) => {
      if (!res.ok && attempt === 0) {
        setTimeout(() => persist(purpose, grant, 1), 2000);
      }
    })
    .catch(() => {
      if (attempt === 0) setTimeout(() => persist(purpose, grant, 1), 2000);
    });
}

export function ConsentProvider({ children }: { children: React.ReactNode }) {
  const [states, setStates] = useState<Record<ConsentPurpose, ConsentState>>({
    ANALYTICS: "unknown",
    OPTIONAL_TRACKING: "unknown",
  });
  const [legalStatus, setLegalStatus] = useState<StatusPayload | undefined>(undefined);

  useEffect(() => {
    setStates(snapshotConsent());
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

  // Server truth (user_consents rows) wins for logged-in users, so a withdrawal
  // made on another device is honored here too; local guest grants are mirrored
  // up so they survive login. 401 = guest, keep local state.
  useEffect(() => {
    let cancelled = false;
    // PreferencesDialog refuses to render until stateResolved is true, which
    // requires legalStatus !== undefined. Returning early for guests skipped
    // statusSync as well, so legalStatus stayed undefined forever and a
    // first-time visitor was never asked to consent  -  the dialog only ever
    // appeared for signed-in users. Only the session-scoped consent-row sync is
    // gated on a session now; the status half resolves for guests locally
    // instead of firing the guaranteed-401 request the old early return avoided.
    const hasSession = hasSessionCookie();
    // Runtime env read (NOT a module const): tests stub this env per-test, and
    // a frozen module value decided the whole sync path at import time  -  the
    // consent row sync silently never ran, leaving decided users "unknown"
    // forever. The same env is read live in applyAnalyticsConsent().
    const analyticsEnabledNow = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY);
    const consentSync =
      hasSession && analyticsEnabledNow
        ? (async () => {
          try {
            const res = await fetch("/api/legal/consent", { cache: "no-store" });
            if (res.status !== 200) return;
            const json = await res.json().catch(() => null);
            const rows: Array<{ purpose: string; status: string }> = Array.isArray(json?.data)
              ? json.data
              : [];
            if (cancelled) return;
            const byPurpose = new Map(rows.map((row) => [row.purpose, row.status]));
            // A non-empty row list means this user has a consent record on
            // file  -  the withdraw path stores absence (the row is deleted), so
            // an unrecorded purpose after that is the explicit opt-out
            // default, NOT "never asked". Defaulting it to unknown used to
            // re-show the dialog forever for users who deliberately turned a
            // purpose off. An empty record (never touched consent) stays
            // undecided so the dialog still shows.
            const hasRecord = rows.length > 0;
            for (const purpose of CONSENT_PURPOSES) {
              const status = byPurpose.get(purpose);
              if (status === "GRANTED" || status === "WITHDRAWN") {
                setConsentState(purpose, status === "GRANTED" ? "granted" : "declined");
              } else if (getLocalGranted(purpose)) {
                persist(purpose, true);
              } else if (hasRecord) {
                setConsentState(purpose, "declined");
              }
            }
          } catch {
            // Offline / transient failure  -  local state stands.
          }
        })()
      : Promise.resolve();
    const statusSync = hasSession
      ? requestLegalStatus().then((payload) => {
          if (!cancelled) setLegalStatus(payload);
        })
      : // A guest has no per-user acceptance obligations, and /api/legal/status
        // answers 401 without a session cookie. Resolving to an empty status
        // locally marks stateResolved WITHOUT firing that guaranteed-401 request
        // on every logged-out page load  -  which is why the old early return
        // existed. It also let the dialog finally render for guests: blocking
        // stays 0, so the analytics gate below is the only condition left.
        Promise.resolve().then(() => {
          if (!cancelled) setLegalStatus({ status: null });
        });
    void Promise.all([consentSync, statusSync]);
    return () => {
      cancelled = true;
    };
  }, []);

  const syncLocal = useCallback((purpose: ConsentPurpose, grant: boolean) => {
    const next: ConsentState = grant ? "granted" : "declined";
    if (snapshotConsent()[purpose] === next) return;
    // Listener reacts: re-render + applyAnalyticsConsent() SDK gating.
    setConsentState(purpose, next);
  }, []);

  const setPurpose = useCallback(
    (purpose: ConsentPurpose, grant: boolean) => {
      const next: ConsentState = grant ? "granted" : "declined";
      if (snapshotConsent()[purpose] === next) return;
      setConsentState(purpose, next);
      persist(purpose, grant);
    },
    []
  );

  const decide = useCallback((grant: boolean) => {
    const next: ConsentState = grant ? "granted" : "declined";
    const changed = CONSENT_PURPOSES.filter((purpose) => snapshotConsent()[purpose] !== next);
    if (changed.length === 0) return;
    for (const purpose of changed) setConsentState(purpose, next);
    persist(changed, grant);
  }, []);

  const value = useMemo<ConsentContextValue & { legalStatus: StatusPayload | undefined }>(
    () => ({ states, decide, setPurpose, syncLocal, legalStatus }),
    [states, decide, setPurpose, syncLocal, legalStatus]
  );

  return (
    <ConsentContext.Provider value={value}>
      {children}
      <PreferencesDialog />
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
