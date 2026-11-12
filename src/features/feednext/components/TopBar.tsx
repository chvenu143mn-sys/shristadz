"use client";

import { FEED_TABS, type FeedTabId } from "@/lib/navigation";

type TopBarProps = {
  tab: FeedTabId;
  onTabChange: (tab: FeedTabId) => void;
  style?: React.CSSProperties;
};

export function TopBar({ tab, onTabChange, style }: TopBarProps) {
  return (
    <header className="fn-topbar fn-topbar--centered" style={style}>
      <div className="fn-topbar-side" aria-hidden />
      <nav className="fn-tabs" aria-label="Feed tabs">
        {FEED_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={tab === t.id ? "fn-tab active" : "fn-tab"}
            onClick={() => onTabChange(t.id)}
            aria-pressed={tab === t.id}
          >
            {t.label}
          </button>
        ))}
      </nav>
      <div className="fn-topbar-side right" aria-hidden />
    </header>
  );
}
