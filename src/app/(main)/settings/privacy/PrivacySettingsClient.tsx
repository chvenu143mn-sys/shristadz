"use client";

import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { useRef, useState } from "react";
import { useContent } from "@/lib/use-content";
import { useToast } from "@/lib/ui/Toast";
import "@/features/settings/settings.css";

export type PrivacySettings = {
  isPrivateAccount: boolean;
  videoVisibility: "everyone" | "followers" | "only_me";
  showLikedVideos: boolean;
  allowComments: boolean;
  saveWatchHistory: boolean;
};

type ToggleRowProps = {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
};

function ToggleRow({ label, description, checked, disabled, onChange }: ToggleRowProps) {
  return (
    <div className="st-toggleRow">
      <div className="st-toggleMeta">
        <p className="st-toggleLabel">{label}</p>
        <p className="st-toggleSub">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`st-toggle ${checked ? "st-toggle--on" : ""}`}
      >
        <span className="st-toggle-knob" />
      </button>
    </div>
  );
}

const VISIBILITY_OPTIONS: {
  id: PrivacySettings["videoVisibility"];
  key: "everyone" | "followers" | "only_me";
}[] = [
  { id: "everyone", key: "everyone" },
  { id: "followers", key: "followers" },
  { id: "only_me", key: "only_me" },
];

export function PrivacySettingsClient({ initial, isMinor = false }: { initial: PrivacySettings; isMinor?: boolean }) {
  const router = useRouter();
  const goBack = useBack("/settings");
  const { toast } = useToast();
  const { entries: t } = useContent({
    "ui.back_label": "Back",
    "settings.privacy_topbar": "Privacy",
    "settings.privacy_visibility_head": "Who can see your videos",
    "settings.privacy_vis_everyone": "Everyone",
    "settings.privacy_vis_everyone_desc": "Anyone on Getnayi can see your videos",
    "settings.privacy_vis_followers": "Followers",
    "settings.privacy_vis_followers_desc": "Only people who follow you",
    "settings.privacy_vis_only_me": "Only me",
    "settings.privacy_vis_only_me_desc": "Your videos are private",
    "settings.privacy_account_head": "Account",
    "settings.privacy_private_label": "Private account",
    "settings.privacy_private_desc": "Only followers can see your profile and videos",
    "settings.privacy_interactions_head": "Interactions",
    "settings.privacy_liked_label": "Show liked videos on profile",
    "settings.privacy_liked_desc": "Others can see videos you've liked",
    "settings.privacy_comments_label": "Allow comments on your videos",
    "settings.privacy_comments_desc": "People can comment on your videos",
    "settings.privacy_watch_head": "Watch history",
    "settings.privacy_watch_label": "Save watch history",
    "settings.privacy_watch_desc": "Saves the videos you watch to your account so you can pick up where you left off across devices.",
    "settings.privacy_watch_minor_note": "You are under 18. Watch history stays off for your account.",
    "settings.privacy_watch_clear": "Clear watch history",
    "settings.privacy_watch_clearing": "Clearing…",
    "settings.privacy_watch_clear_done": "Watch history cleared",
    "settings.privacy_watch_clear_failed": "Could not clear watch history. Try again.",
    "settings.privacy_tracking_head": "Tracking & consent",
    "settings.privacy_tracking_consent_title": "Privacy & consent",
    "settings.privacy_tracking_consent_sub": "Choose which optional tools you allow — change or withdraw anytime",
    "settings.privacy_tracking_cookies_title": "Cookie Policy & settings",
    "settings.privacy_tracking_cookies_sub": "What cookies are used, and how to change your choices",
    "settings.privacy_rights_head": "Your rights",
    "settings.privacy_rights_delete_title": "Delete account & personal data",
    "settings.privacy_rights_delete_sub": "Erasure — permanent after a 30-day grace window",
  });
  const [privacy, setPrivacy] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chainRef = useRef(Promise.resolve());
  const privacyRef = useRef(initial);

  const visibilityLabel: Record<string, string> = {
    everyone: t["settings.privacy_vis_everyone"],
    followers: t["settings.privacy_vis_followers"],
    only_me: t["settings.privacy_vis_only_me"],
  };
  const visibilityDesc: Record<string, string> = {
    everyone: t["settings.privacy_vis_everyone_desc"],
    followers: t["settings.privacy_vis_followers_desc"],
    only_me: t["settings.privacy_vis_only_me_desc"],
  };

  const save = (patch: Partial<PrivacySettings>) => {
    const snapshot = privacyRef.current;
    const next = { ...snapshot, ...patch };
    privacyRef.current = next;
    setPrivacy(next);
    setSaving(true);
    setError(null);
    chainRef.current = chainRef.current
      .then(async () => {
        const res = await fetch("/api/me/privacy", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (!res.ok) throw new Error("save failed");
      })
      .catch(() => {
        const keys = Object.keys(patch) as (keyof PrivacySettings)[];
        const rebased = { ...privacyRef.current };
        keys.forEach((k) => {
          if (rebased[k] === patch[k]) rebased[k] = snapshot[k] as never;
        });
        privacyRef.current = rebased;
        setPrivacy(rebased);
        setError("Couldn't save  -  try again.");
      })
      .finally(() => {
        setSaving(false);
      });
  };

  const toggle = (key: keyof PrivacySettings, next: boolean) => {
    void save({ [key]: next } as Partial<PrivacySettings>);
  };

  const clearWatchHistory = async () => {
    if (clearing) return;
    setClearing(true);
    try {
      const res = await fetch("/api/me/clear-watch-history", { method: "POST" });
      if (!res.ok) throw new Error("clear failed");
      toast(t["settings.privacy_watch_clear_done"]);
    } catch {
      toast(t["settings.privacy_watch_clear_failed"], "error");
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" aria-label={t["ui.back_label"]} onClick={() => goBack()} className="st-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">{t["settings.privacy_topbar"]}</h1>
        </div>
        {saving && <span className="st-topbar-count">Saving…</span>}
      </header>

      <div className="st-shell" style={{ padding: 0 }}>
        <section className="st-section" style={{ marginTop: 24 }}>
          <h2 className="st-section-head">{t["settings.privacy_visibility_head"]}</h2>
          <div className="st-list">
            {VISIBILITY_OPTIONS.map((opt) => {
              const active = privacy.videoVisibility === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => !active && save({ videoVisibility: opt.id })}
                  className="st-radioRow"
                >
                  <span className="st-radioBody">
                    <span className="st-radioLabel">{visibilityLabel[opt.key]}</span>
                    <span className="st-radioSub">{visibilityDesc[opt.key]}</span>
                  </span>
                  <span className={`st-radioCircle ${active ? "st-radioCircle--on" : ""}`}>
                    {active && <Check size={16} strokeWidth={2} className="st-radioCheck" />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="st-section">
          <h2 className="st-section-head">{t["settings.privacy_account_head"]}</h2>
          <div className="st-card">
            <ToggleRow
              label={t["settings.privacy_private_label"]}
              description={t["settings.privacy_private_desc"]}
              checked={privacy.isPrivateAccount}
              onChange={(v) => toggle("isPrivateAccount", v)}
            />
          </div>
        </section>

        <section className="st-section">
          <h2 className="st-section-head">{t["settings.privacy_interactions_head"]}</h2>
          <div className="st-card">
            <ToggleRow
              label={t["settings.privacy_liked_label"]}
              description={t["settings.privacy_liked_desc"]}
              checked={privacy.showLikedVideos}
              onChange={(v) => toggle("showLikedVideos", v)}
            />
            <div className="st-divider" />
            <ToggleRow
              label={t["settings.privacy_comments_label"]}
              description={t["settings.privacy_comments_desc"]}
              checked={privacy.allowComments}
              onChange={(v) => toggle("allowComments", v)}
            />
          </div>
        </section>

        <section className="st-section">
          <h2 className="st-section-head">{t["settings.privacy_watch_head"]}</h2>
          <div className="st-card">
            {isMinor && (
              <p className="st-help" style={{ paddingBottom: 8 }}>
                {t["settings.privacy_watch_minor_note"]}
              </p>
            )}
            <ToggleRow
              label={t["settings.privacy_watch_label"]}
              description={t["settings.privacy_watch_desc"]}
              checked={isMinor ? false : privacy.saveWatchHistory}
              disabled={saving || isMinor}
              onChange={(v) => toggle("saveWatchHistory", v)}
            />
            <div className="st-divider" />
            <button
              type="button"
              onClick={() => void clearWatchHistory()}
              disabled={clearing}
              className="st-btn st-btn--secondary"
              style={{ width: "100%", marginTop: 12 }}
            >
              {clearing ? t["settings.privacy_watch_clearing"] : t["settings.privacy_watch_clear"]}
            </button>
          </div>
        </section>

        <section className="st-section">
          <h2 className="st-section-head">{t["settings.privacy_tracking_head"]}</h2>
          <div className="st-list">
            <Link href="/settings/legal/consent" className="st-row">
              <span className="st-row-body">
                <span className="st-row-title">{t["settings.privacy_tracking_consent_title"]}</span>
                <span className="st-row-sub">{t["settings.privacy_tracking_consent_sub"]}</span>
              </span>
              <span className="st-chevron">
                <ChevronRight size={18} strokeWidth={1.75} />
              </span>
            </Link>
            <Link href="/legal/cookies" className="st-row">
              <span className="st-row-body">
                <span className="st-row-title">{t["settings.privacy_tracking_cookies_title"]}</span>
                <span className="st-row-sub">{t["settings.privacy_tracking_cookies_sub"]}</span>
              </span>
              <span className="st-chevron">
                <ChevronRight size={18} strokeWidth={1.75} />
              </span>
            </Link>
          </div>
        </section>

        <section className="st-section">
          <h2 className="st-section-head">{t["settings.privacy_rights_head"]}</h2>
          <div className="st-list">
            <Link href="/settings/account" className="st-row">
              <span className="st-row-body">
                <span className="st-row-title">{t["settings.privacy_rights_delete_title"]}</span>
                <span className="st-row-sub">{t["settings.privacy_rights_delete_sub"]}</span>
              </span>
              <span className="st-chevron">
                <ChevronRight size={18} strokeWidth={1.75} />
              </span>
            </Link>
          </div>
        </section>

        {error && (
          <p className="st-error" style={{ textAlign: "center", padding: "16px 16px 0" }} role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
