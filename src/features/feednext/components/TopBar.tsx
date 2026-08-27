"use client";

import Link from "next/link";
import { Search, Volume2, VolumeX } from "lucide-react";
import type { FeedTab } from "@/features/feed/FeedController";

type TopBarProps = {
  tab: FeedTab;
  onTabChange: (tab: FeedTab) => void;
  soundOn: boolean;
  onToggleSound: () => void;
  style?: React.CSSProperties;
};

export function TopBar({ tab, onTabChange, soundOn, onToggleSound, style }: TopBarProps) {
  return (
    <header className="fn-topbar" style={style}>
      <div className="fn-topbar-side">
        <Link href="/search" className="fn-iconbtn" aria-label="Search">
          <Search size={18} strokeWidth={2} />
        </Link>
      </div>
      <nav className="fn-tabs" aria-label="Feed tabs">
        <button
          type="button"
          className={tab === "for-you" ? "fn-tab active" : "fn-tab"}
          onClick={() => onTabChange("for-you")}
          aria-pressed={tab === "for-you"}
        >
          For You
        </button>
        <button
          type="button"
          className={tab === "following" ? "fn-tab active" : "fn-tab"}
          onClick={() => onTabChange("following")}
          aria-pressed={tab === "following"}
        >
          Following
        </button>
      </nav>
      <div className="fn-topbar-side right">
        <button
          type="button"
          className={soundOn ? "fn-iconbtn" : "fn-iconbtn muted-pill"}
          onClick={onToggleSound}
          aria-label={soundOn ? "Mute sound" : "Unmute sound"}
          aria-pressed={soundOn}
        >
          {soundOn ? <Volume2 size={18} strokeWidth={2} /> : <VolumeX size={18} strokeWidth={2} />}
        </button>
      </div>
    </header>
  );
}
