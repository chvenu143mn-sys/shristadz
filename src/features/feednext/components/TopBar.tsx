"use client";

import type { FeedTab } from "@/features/feed/FeedController";

type TopBarProps = {
  tab: FeedTab;
  onTabChange: (tab: FeedTab) => void;
  style?: React.CSSProperties;
};

export function TopBar({ tab, onTabChange, style }: TopBarProps) {
  return (
    <header className="fn-topbar fn-topbar--centered" style={style}>
      <div className="fn-topbar-side" aria-hidden />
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
      <div className="fn-topbar-side right" aria-hidden />
    </header>
  );
}
