"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import {
  isPushSupported,
  getPermissionState,
  subscribeToPush,
  unsubscribeFromPush,
  sendSubscriptionToBackend,
} from "@/lib/push";
import "@/features/settings/settings.css";

type NotificationPreferences = {
  likes: boolean;
  comments: boolean;
  followers: boolean;
  mentions: boolean;
  product_updates: boolean;
  price_drops: boolean;
  creator_updates: boolean;
  brand_opportunities: boolean;
  platform_updates: boolean;
  security_alerts: boolean;
  legal_updates_push: boolean;
  marketing_email: boolean;
} | null;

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

function Toggle({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      disabled={disabled}
      className={`st-toggle ${checked ? "st-toggle--on" : ""}`}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <span className="st-toggle-knob" />
    </button>
  );
}

export function NotificationsSettingsClient({
  user,
  preferences: initialPrefs,
  subscriptionCount: initialSubCount,
}: Props) {
  const [prefs, setPrefs] = useState(initialPrefs);
  const [pushSupported] = useState(isPushSupported);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | "unsupported">(getPermissionState);
  const [subscriptionCount, setSubscriptionCount] = useState(initialSubCount);
  const [saving, setSaving] = useState(false);
  const [pushSaving, setPushSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updatePref = async (key: keyof NonNullable<NotificationPreferences>, value: boolean) => {
    const updated = { ...prefs, [key]: value } as NonNullable<NotificationPreferences>;
    setPrefs(updated);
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
      setPrefs(prefs);
      setError("Failed to save preference. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleEnablePush = async () => {
    setPushSaving(true);
    setError(null);

    try {
      const subscription = await subscribeToPush();
      if (!subscription) {
        const perm = getPermissionState();
        setPushPermission(perm);
        if (perm === "denied") {
          setError("Notifications are blocked by your browser. Open browser settings to enable them.");
        }
        return;
      }

      const result = await sendSubscriptionToBackend(subscription);
      if (!result.ok) throw new Error(result.error);

      setPushPermission("granted");
      setSubscriptionCount((c) => c + 1);
    } catch {
      setError("Couldn't enable notifications. Try again.");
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

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <Link href="/settings" aria-label="Back" className="st-backbtn" style={{ display: "flex" }}>
            <ChevronLeft size={20} strokeWidth={2} />
          </Link>
          <h1 className="st-topbar-title">Notifications</h1>
        </div>
      </header>

      <div className="st-shell" style={{ paddingTop: 16, paddingBottom: 24, display: "flex", flexDirection: "column", gap: 24 }}>
        <p className="st-help">Choose what you get notified about.</p>

        {error && <div className="st-errorBox">{error}</div>}

        {SECTIONS.map((section) => (
          <div key={section.label} className="st-section" style={{ marginTop: 0 }}>
            <h2 className="st-section-head st-section-head--upper">{section.label}</h2>
            <div className="st-card" style={{ display: "flex", flexDirection: "column" }}>
              {section.fields.map((field) => (
                <div key={field.key} className="st-toggleRow">
                  <span className="st-toggleLabel" style={{ flex: 1 }}>
                    {field.label}
                  </span>
                  <Toggle
                    checked={prefs?.[field.key] ?? true}
                    onChange={() => updatePref(field.key, !(prefs?.[field.key] ?? true))}
                    disabled={saving}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}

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
              ) : subscriptionCount > 0 ? (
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
            {subscriptionCount > 0 && (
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
