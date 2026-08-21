"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Switch } from "@/components/ui/Switch";
import { TopBar } from "@/components/ui/TopBar";
import { cn } from "@/utils/cn";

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

function ToggleRow({ label, description, checked, disabled, onChange }: ToggleRowProps) {
  return (
    <div className="flex items-center gap-4 px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="text-body text-ink">{label}</p>
        <p className="mt-0.5 text-caption text-ink-3">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} label={label} />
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
  const [privacy, setPrivacy] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (patch: Partial<PrivacySettings>, prev: PrivacySettings) => {
    setPrivacy({ ...prev, ...patch });
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/me/privacy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("save failed");
    } catch {
      setPrivacy(prev);
      setError("Couldn't save — try again.");
    } finally {
      setSaving(false);
    }
  };

  const toggle = (key: keyof PrivacySettings, next: boolean) => {
    void save({ [key]: next } as Partial<PrivacySettings>, privacy);
  };

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <TopBar
        title="Privacy"
        showBack
        onBack={() => router.back()}
        loading={saving}
      />

      <div className="pb-8">
        <section className="pt-6">
          <h2 className="px-4 pb-2 text-caption font-medium text-ink-3">Who can see your videos</h2>
          <ul className="divide-y divide-line border-y border-line bg-surface">
            {VISIBILITY_OPTIONS.map((opt) => {
              const active = privacy.videoVisibility === opt.id;
              return (
                <li key={opt.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => !active && save({ videoVisibility: opt.id }, privacy)}
                    className="flex w-full items-center gap-4 px-4 py-3.5 text-left transition-colors duration-state ease-calm hover:bg-surface active:bg-surface-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-body text-ink">{opt.label}</p>
                      <p className="mt-0.5 text-caption text-ink-3">{opt.description}</p>
                    </div>
                    <span
                      className={cn(
                        "flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border transition-colors duration-state ease-calm",
                        active ? "border-ink bg-ink" : "border-line-strong bg-transparent"
                      )}
                    >
                      {active && <Check size={16} strokeWidth={2} className="text-bg" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="pt-6">
          <h2 className="px-4 pb-2 text-caption font-medium text-ink-3">Account</h2>
          <div className="divide-y divide-line border-y border-line bg-surface">
            <ToggleRow
              label="Private account"
              description="Only followers can see your profile and videos"
              checked={privacy.isPrivateAccount}
              onChange={(v) => toggle("isPrivateAccount", v)}
            />
          </div>
        </section>

        <section className="pt-6">
          <h2 className="px-4 pb-2 text-caption font-medium text-ink-3">Interactions</h2>
          <div className="divide-y divide-line border-y border-line bg-surface">
            <ToggleRow
              label="Show liked videos on profile"
              description="Others can see videos you've liked"
              checked={privacy.showLikedVideos}
              onChange={(v) => toggle("showLikedVideos", v)}
            />
            <ToggleRow
              label="Allow comments on your videos"
              description="People can comment on your videos"
              checked={privacy.allowComments}
              onChange={(v) => toggle("allowComments", v)}
            />
          </div>
        </section>

        {error && (
          <p className="mt-6 px-4 text-center text-caption text-like" role="status">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
