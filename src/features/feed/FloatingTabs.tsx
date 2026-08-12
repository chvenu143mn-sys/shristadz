"use client";

import { useCallback, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/utils/cn";
import { useFeedAuth } from "@/providers/feed-context";

type FeedTab = "for-you" | "following";

export function FloatingTabs({ onTabChange }: { onTabChange?: (tab: FeedTab) => void }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { authState } = useFeedAuth();

  const [mode, setMode] = useState<FeedTab>(
    searchParams.get("tab") === "following" ? "following" : "for-you"
  );

  const selectTab = useCallback(
    (tab: FeedTab) => {
      setMode(tab);
      onTabChange?.(tab);
    },
    [onTabChange]
  );

  const handleFollowingClick = () => {
    if (authState === "AUTHENTICATED") {
      selectTab("following");
    } else {
      // Auth-gated: send anonymous users to the sign-in gate, return to the following tab
      router.push(`/login?redirect=${encodeURIComponent("/feed?tab=following")}`);
    }
  };

  return (
    <div className="fixed inset-x-0 top-0 z-header flex justify-center"
         style={{ paddingTop: "calc(12px + env(safe-area-inset-top))" }}>
      <div className="flex items-center gap-2.5 bg-black/30 backdrop-blur-md rounded-full px-4 py-2">
        <button
          type="button"
          onClick={handleFollowingClick}
          className={cn(
            "text-label transition-colors duration-state ease-calm",
            mode === "following" ? "font-semibold text-white" : "text-white/60"
          )}
        >
          Following
        </button>
        <span className="text-white/40" aria-hidden>·</span>
        <button
          type="button"
          onClick={() => selectTab("for-you")}
          className={cn(
            "text-label transition-colors duration-state ease-calm",
            mode === "for-you" ? "font-semibold text-white" : "text-white/60"
          )}
        >
          For You
        </button>
      </div>
    </div>
  );
}
