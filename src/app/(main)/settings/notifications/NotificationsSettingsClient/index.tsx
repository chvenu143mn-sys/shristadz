"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { ChevronLeft } from "lucide-react";
import {
  isPushSupported,
  getPermissionState,
  registerServiceWorker,
  subscribeToPush,
  unsubscribeFromPush,
  sendSubscriptionToBackend,
  ensureVapidKeyLoaded,
  explainPushError,
} from "@/lib/push";
import { ToggleGroup } from "./parts/ToggleGroup";
import { QuietHoursSection } from "./parts/QuietHours";
import type { NotificationPreferences } from "./parts/ToggleGroup";
import "@/features/settings/settings.css";

type Props = {
  user: { id: string; email?: string | null };
  preferences: NotificationPreferences;
  subscriptionCount: number;
};

const SECTIONS = [
  {
    label: "Social",
    fields: [
      { key: "likes" as const, label: "Likes" },
      { key: "comments" as const, label: "Comments" },
      { key: "followers" as const, label: "New followers" },
      { key: "mentions" as const, label: "Mentions" },
    ],
  },
  {
    label: "Shopping",
    fields: [
      { key: "product_updates" as const, label: "Product updates" },
      { key: "price_drops" as const, label: "Price drops" },
    ],
  },
  {
    label: "Creator",
    fields: [
      { key: "creator_updates" as const, label: "Creator updates" },
      { key: "brand_opportunities" as const, label: "Brand opportunities" },
    ],
  },
  {
    label: "Getnayi",
    fields: [
      { key: "platform_updates" as const, label: "Platform updates" },
      { key: "security_alerts" as const, label: "Security alerts" },
    ],
  },
];

export function NotificationsSettingsClient({
  user,
  preferences: initialPrefs,
  subscriptionCount: initialSubCount,
}: Props) {
  const [prefs, setPrefs] = useState(initialPrefs);
  const prefsRef = useRef(initialPrefs);
  const syncPrefs = (next: NotificationPreferences) => {
    prefsRef.current = next;
    setPrefs(next);
  };
  const [pushSupported, setPushSupported] = useState(false);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const [subscriptionCount, setSubscriptionCount] = useState(initialSubCount);
  const [saving, setSaving] = useState(false);
  const [pushSaving, setPushSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Preload VAPID key + service worker on mount so the Enable tap path is
  // synchronous (Chrome Android drops user-activation across awaits).
  useEffect(() => {
    const supported = isPushSupported();
    setPushSupported(supported);
    if (!supported) return;
    setPushPermission(getPermissionState());
    let cancelled = false;
    (async () => {
      try {
        await ensureVapidKeyLoaded();
        await registerServiceWorker();
      } catch {
        // non-fatal  -  subscribeToPush re-registers if needed
      }
      if (!cancelled) {
        const next = getPermissionState();
        setPushPermission(next);
        const reg = await navigator.serviceWorker.ready;
        const existing = await reg.pushManager.getSubscription();
        if (!cancelled && existing) {
          const { ok } = await sendSubscriptionToBackend(existing);
          if (ok) setSubscriptionCount((c) => Math.max(c, 1));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const updatePref = async (key: keyof NonNullable<NotificationPreferences>, value: boolean) => {
    const snapshot = prefsRef.current;
    const updated = { ...snapshot, [key]: value } as NonNullable<NotificationPreferences>;
    syncPrefs(updated);
    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/push/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: value }),
      });
      if (!res.ok) throw new Error("Failed to save");
    } catch {
      syncPrefs(snapshot);
      setError("Failed to save preference. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleEnablePush = async () => {
    setPushSaving(true);
    setError(null);

    try {
      // VAPID key and SW registration were preloaded on mount, so this path
      // stays inside the user-activation window on Chrome Android.
      const subscription = await subscribeToPush();

      const result = await sendSubscriptionToBackend(subscription);
      if (!result.ok) throw new Error(result.error);

      setPushPermission("granted");
      setSubscriptionCount((c) => c + 1);
      setError(null);
    } catch (err) {
      const perm = getPermissionState();
      setPushPermission(perm);
      setError(explainPushError(err));
      console.error("Enable push error:", err);
    } finally {
      setPushSaving(false);
    }
  };

  const handleDisablePush = async () => {
    setPushSaving(true);
    setError(null);

    try {
      await unsubscribeFromPush();
      setSubscriptionCount((c) => Math.max(0, c - 1));
    } catch {
      setError("Couldn't disable notifications. Try again.");
    } finally {
      setPushSaving(false);
    }
  };

  const permissionLabel =
    pushPermission === "granted"
      ? "Enabled"
      : pushPermission === "denied"
        ? "Blocked"
        : pushPermission === "unsupported"
          ? "Not supported"
          : "Not yet enabled";

  const permissionColor =
    pushPermission === "granted"
      ? "var(--st-success)"
      : pushPermission === "denied"
        ? "var(--st-error)"
        : "var(--st-ink-3)";

  useEffect(() => {
    if (pushPermission !== "default") return;
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        const next = getPermissionState();
        setPushPermission(next);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [pushPermission]);

  const router = useRouter();
  const goBack = useBack("/settings");

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" aria-label="Back" onClick={() => goBack()} className="st-backbtn" style={{ display: "flex" }}>
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">Notifications</h1>
        </div>
      </header>

      <div className="st-shell" style={{ paddingTop: 16, paddingBottom: 24, display: "flex", flexDirection: "column", gap: 24 }}>
        <p className="st-help">Choose what you get notified about.</p>

        {error && <div className="st-errorBox">{error}</div>}

        {SECTIONS.map((section) => (
          <ToggleGroup
            key={section.label}
            section={section}
            prefs={prefs}
            updatePref={updatePref}
            saving={saving}
          />
        ))}

        <QuietHoursSection />

        <div className="st-section" style={{ marginTop: 0 }}>
          <h2 className="st-section-head st-section-head--upper">Push Notifications</h2>
          <div className="st-card" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <p className="st-row-title">Browser push</p>
                <p style={{ fontSize: 12, color: permissionColor }}>{permissionLabel}</p>
              </div>
              {!pushSupported ? (
                <span className="st-help">Unsupported</span>
              ) : pushPermission === "denied" ? (
                <span style={{ fontSize: 12, color: "var(--st-error)" }}>Blocked by browser</span>
              ) : subscriptionCount > 0 || pushPermission === "granted" ? (
                <button type="button" onClick={handleDisablePush} disabled={pushSaving} className="st-btn st-btn--secondary st-btn--pill">
                  {pushSaving ? "Disabling…" : "Disable"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleEnablePush}
                  disabled={pushSaving}
                  className="st-btn st-btn--primary st-btn--pill"
                >
                  {pushSaving ? "Enabling…" : "Enable"}
                </button>
              )}
            </div>
            {pushPermission === "denied" && (
              <p className="st-help">Notifications are blocked by your browser. Open browser settings to enable them.</p>
            )}
            {pushPermission === "default" && (
              <p className="st-help">Tap Enable, then allow notifications in the browser prompt.</p>
            )}
            {pushPermission === "granted" && subscriptionCount > 0 && (
              <p className="st-help">
                {subscriptionCount} active device{subscriptionCount !== 1 ? "s" : ""}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
