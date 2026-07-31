"use client";

import { ChevronLeft, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "@/utils/cn";

type ToggleRowProps = {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
};

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-[28px] w-[48px] shrink-0 rounded-full transition-colors duration-state ease-calm",
        checked ? "bg-accent" : "bg-surface-2"
      )}
    >
      <span
        className={cn(
          "absolute top-[3px] h-[22px] w-[22px] rounded-full bg-white shadow-sm transition-transform duration-state ease-calm",
          checked ? "translate-x-[23px]" : "translate-x-[3px]"
        )}
      />
    </button>
  );
}

function ToggleRow({ label, description, checked, onChange }: ToggleRowProps) {
  return (
    <div className="flex items-center gap-4 px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="text-body text-ink">{label}</p>
        <p className="mt-0.5 text-caption text-ink-3">{description}</p>
      </div>
      <Toggle checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

type Visibility = "everyone" | "followers" | "only-me";

const visibilityOptions: { id: Visibility; label: string; description: string }[] = [
  { id: "everyone", label: "Everyone", description: "Anyone on Getnayi can see your videos" },
  { id: "followers", label: "Followers", description: "Only people who follow you" },
  { id: "only-me", label: "Only me", description: "Your videos are private" },
];

export default function PrivacyPage() {
  const router = useRouter();

  const [privateAccount, setPrivateAccount] = useState(false);
  const [activityStatus, setActivityStatus] = useState(true);
  const [messagesFromAll, setMessagesFromAll] = useState(true);
  const [showLiked, setShowLiked] = useState(false);
  const [allowComments, setAllowComments] = useState(true);
  const [allowDuets, setAllowDuets] = useState(true);
  const [visibility, setVisibility] = useState<Visibility>("everyone");

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-xl"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="flex items-center gap-1 px-2 pb-3 pt-3">
          <button
            type="button"
            aria-label="Back"
            onClick={() => router.back()}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink transition-colors duration-state ease-calm hover:bg-white/8 active:bg-white/12"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="text-title font-bold tracking-tight">Privacy</h1>
        </div>
      </header>

      <div className="pb-8">
        <section className="pt-6">
          <h2 className="px-4 pb-2 text-caption font-medium text-ink-3">Who can see your videos</h2>
          <ul className="divide-y divide-line border-y border-line bg-surface">
            {visibilityOptions.map((opt) => {
              const active = visibility === opt.id;
              return (
                <li key={opt.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setVisibility(opt.id)}
                    className="flex w-full items-center gap-4 px-4 py-3.5 text-left transition-colors duration-state ease-calm hover:bg-white/5 active:bg-white/8"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-body text-ink">{opt.label}</p>
                      <p className="mt-0.5 text-caption text-ink-3">{opt.description}</p>
                    </div>
                    <span
                      className={cn(
                        "flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border transition-colors duration-state ease-calm",
                        active ? "border-accent bg-accent" : "border-line-strong bg-transparent"
                      )}
                    >
                      {active && <Check size={13} strokeWidth={3} className="text-white" />}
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
              description="Only people who follow you can see your videos"
              checked={privateAccount}
              onChange={setPrivateAccount}
            />
            <ToggleRow
              label="Show activity status"
              description="Let followers see when you're active"
              checked={activityStatus}
              onChange={setActivityStatus}
            />
          </div>
        </section>

        <section className="pt-6">
          <h2 className="px-4 pb-2 text-caption font-medium text-ink-3">Interactions</h2>
          <div className="divide-y divide-line border-y border-line bg-surface">
            <ToggleRow
              label="Allow messages from everyone"
              description="Anyone can send you a direct message"
              checked={messagesFromAll}
              onChange={setMessagesFromAll}
            />
            <ToggleRow
              label="Show liked videos on profile"
              description="Others can see videos you've liked"
              checked={showLiked}
              onChange={setShowLiked}
            />
            <ToggleRow
              label="Allow comments on videos"
              description="People can comment on your videos"
              checked={allowComments}
              onChange={setAllowComments}
            />
            <ToggleRow
              label="Allow duets and stitches"
              description="Others can remix your videos"
              checked={allowDuets}
              onChange={setAllowDuets}
            />
          </div>
        </section>
      </div>
    </main>
  );
}
