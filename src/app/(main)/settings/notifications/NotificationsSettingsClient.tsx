"use client";

import { useState } from "react";
import { TopBar } from "@/components/ui/TopBar";
import { cn } from "@/utils/cn";
import {
  isPushSupported,
  getPermissionState,
  subscribeToPush,
  unsubscribeFromPush,
  sendSubscriptionToBackend,
} from "@/lib/push";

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
      className={cn(
        "relative h-[28px] w-[48px] shrink-0 cursor-pointer rounded-full transition-colors duration-state ease-calm",
        checked ? "bg-white" : "bg-surface-2",
        disabled && "cursor-not-allowed opacity-50"
      )}
    >
      <span
        className={cn(
          "absolute top-[3px] h-[22px] w-[22px] rounded-full transition-transform duration-state ease-calm",
          checked ? "translate-x-[23px] bg-black" : "translate-x-[3px] bg-ink-2"
        )}
      />
    </button>
  );
}

export function NotificationsSettingsClient({
  user,
  preferences: initialPrefs,
  subscriptionCount: initialSubCount,
}: Props) {
  const [prefs, setPrefs] = useState(initialPrefs);
  const [pushSupported, setPushSupported] = useState(isPushSupported);
  const [pushPermission, setPushPermission] = useState<
    NotificationPermission | "unsupported"
  >(getPermissionState);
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
      ? "text-success"
      : pushPermission === "denied"
        ? "text-error"
        : "text-ink-3";

  return (
    <div className="min-h-dvh bg-bg">
      <TopBar title="Notifications" showBack backHref="/settings" />
      <div className="max-w-lg mx-auto px-4 py-6 pb-28 space-y-8">
        <p className="text-caption text-ink-3">Choose what you get notified about.</p>

        {error && (
          <div className="rounded-rmd bg-error/10 border border-error/20 px-4 py-3 text-error text-caption">
            {error}
          </div>
        )}

        {SECTIONS.map((section) => (
          <div key={section.label}>
            <h2 className="text-micro font-medium text-ink-3 uppercase tracking-wider mb-3">
              {section.label}
            </h2>
            <div className="space-y-1">
              {section.fields.map((field) => (
                <div
                  key={field.key}
                  className="flex items-center justify-between py-3 px-4 rounded-rmd bg-surface"
                >
                  <span className="text-ink text-body">{field.label}</span>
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

        <div>
          <h2 className="text-micro font-medium text-ink-3 uppercase tracking-wider mb-3">
            Push Notifications
          </h2>
          <div className="bg-surface rounded-rmd p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-ink text-body">Browser push</p>
                <p className={`text-micro ${permissionColor}`}>{permissionLabel}</p>
              </div>
              {!pushSupported ? (
                <span className="text-micro text-ink-3">Unsupported</span>
              ) : pushPermission === "denied" ? (
                <span className="text-micro text-error">Blocked by browser</span>
              ) : subscriptionCount > 0 ? (
                <button
                  onClick={handleDisablePush}
                  disabled={pushSaving}
                  className="rounded-full border border-line px-4 py-2 text-label text-ink hover:border-line-strong transition-colors min-h-[44px]"
                >
                  {pushSaving ? "Disabling..." : "Disable"}
                </button>
              ) : (
                <button
                  onClick={handleEnablePush}
                  disabled={pushSaving}
                  className="rounded-full bg-accent px-4 py-2 text-label text-accent-ink font-medium hover:bg-accent-hover transition-colors min-h-[44px]"
                >
                  {pushSaving ? "Enabling..." : "Enable"}
                </button>
              )}
            </div>
            {pushPermission === "denied" && (
              <p className="text-micro text-ink-3">
                Notifications are blocked by your browser. Open browser settings
                to enable them.
              </p>
            )}
            {subscriptionCount > 0 && (
              <p className="text-micro text-ink-3">
                {subscriptionCount} active device{subscriptionCount !== 1 ? "s" : ""}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
