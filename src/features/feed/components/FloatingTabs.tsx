"use client";

import { cn } from "@/utils/cn";

type FeedMode = "following" | "foryou";

type FloatingTabsProps = {
  mode: FeedMode;
  onModeChange: (mode: FeedMode) => void;
};

export function FloatingTabs({ mode, onModeChange }: FloatingTabsProps) {
  return (
    <div
      className="fixed inset-x-0 top-0 z-header flex justify-center"
      style={{ paddingTop: "calc(12px + env(safe-area-inset-top))" }}
    >
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => onModeChange("following")}
          className={cn(
            "text-label transition-colors duration-state ease-calm",
            mode === "following" ? "font-semibold text-ink" : "text-ink-3"
          )}
        >
          Following
        </button>
        <span className="text-ink-3" aria-hidden>·</span>
        <button
          type="button"
          onClick={() => onModeChange("foryou")}
          className={cn(
            "text-label transition-colors duration-state ease-calm",
            mode === "foryou" ? "font-semibold text-ink" : "text-ink-3"
          )}
        >
          For You
        </button>
      </div>
    </div>
  );
}
