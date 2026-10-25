"use client";

import { Check, ChevronLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { useRef, useState } from "react";
import "@/features/settings/settings.css";

export type PrivacySettings = {
  isPrivateAccount: boolean;
  videoVisibility: "everyone" | "followers" | "only_me";
  showLikedVideos: boolean;
  allowComments: boolean;
};

type ToggleRowProps = {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
};

function ToggleRow({ label, description, checked, onChange }: ToggleRowProps) {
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
  label: string;
  description: string;
}[] = [
  { id: "everyone", label: "Everyone", description: "Anyone on Getnayi can see your videos" },
  { id: "followers", label: "Followers", description: "Only people who follow you" },
  { id: "only_me", label: "Only me", description: "Your videos are private" },
];

export function PrivacySettingsClient({ initial }: { initial: PrivacySettings }) {
  const router = useRouter();
  const goBack = useBack("/settings");
  const [privacy, setPrivacy] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chainRef = useRef(Promise.resolve());
  const privacyRef = useRef(initial);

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

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" aria-label="Back" onClick={() => goBack()} className="st-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">Privacy</h1>
        </div>
        {saving && <span className="st-topbar-count">Saving…</span>}
      </header>

      <div className="st-shell" style={{ padding: 0 }}>
        <section className="st-section" style={{ marginTop: 24 }}>
          <h2 className="st-section-head">Who can see your videos</h2>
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
                    <span className="st-radioLabel">{opt.label}</span>
                    <span className="st-radioSub">{opt.description}</span>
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
          <h2 className="st-section-head">Account</h2>
          <div className="st-card">
            <ToggleRow
              label="Private account"
              description="Only followers can see your profile and videos"
              checked={privacy.isPrivateAccount}
              onChange={(v) => toggle("isPrivateAccount", v)}
            />
          </div>
        </section>

        <section className="st-section">
          <h2 className="st-section-head">Interactions</h2>
          <div className="st-card">
            <ToggleRow
              label="Show liked videos on profile"
              description="Others can see videos you've liked"
              checked={privacy.showLikedVideos}
              onChange={(v) => toggle("showLikedVideos", v)}
            />
            <div className="st-divider" />
            <ToggleRow
              label="Allow comments on your videos"
              description="People can comment on your videos"
              checked={privacy.allowComments}
              onChange={(v) => toggle("allowComments", v)}
            />
          </div>
        </section>

        {error && (
          <p className="st-error" style={{ textAlign: "center", padding: "16px 16px 0" }} role="status">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
