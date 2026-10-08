"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CONSENT_PURPOSES,
  setConsentState,
  snapshotConsent,
  subscribeConsent,
  type ConsentPurpose,
  type ConsentState,
} from "@/lib/consent-client";
import { ConsentContext, type ConsentContextValue } from "@/providers/consent-context";
import { PreferencesDialog } from "@/features/legal/PreferencesDialog";
import { AnalyticsTracker } from "@/components/AnalyticsTracker";
import { applyAnalyticsConsent } from "@/services/analytics";

// Consent only matters when the SDK can actually run; without a baked-in key
// there is nothing to gate, so neither the banner nor the sync pass do work.
const analyticsEnabled = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY);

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
    if (!analyticsEnabled) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/legal/consent", { cache: "no-store" });
        if (res.status !== 200) return;
        const json = await res.json().catch(() => null);
        const rows: Array<{ purpose: string; status: string }> = Array.isArray(json?.data)
          ? json.data
          : [];
        if (cancelled) return;
        const byPurpose = new Map(rows.map((row) => [row.purpose, row.status]));
        for (const purpose of CONSENT_PURPOSES) {
          const status = byPurpose.get(purpose);
          if (status === "GRANTED" || status === "WITHDRAWN") {
            setConsentState(purpose, status === "GRANTED" ? "granted" : "declined");
          } else if (getLocalGranted(purpose)) {
            persist(purpose, true);
          }
        }
      } catch {
        // Offline / transient failure — local state stands.
      }
    })();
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

  const value = useMemo<ConsentContextValue>(
    () => ({ states, decide, setPurpose, syncLocal }),
    [states, decide, setPurpose, syncLocal]
  );

  return (
    <ConsentContext.Provider value={value}>
      {children}
      <PreferencesDialog />
      <AnalyticsTracker />
    </ConsentContext.Provider>
  );
}

function getLocalGranted(purpose: ConsentPurpose): boolean {
  return snapshotConsent()[purpose] === "granted";
}
