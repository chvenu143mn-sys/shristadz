"use client";

import Link from "next/link";
import { Bell, Search } from "lucide-react";
import { FEED_TABS, type FeedTabId } from "@/lib/navigation";
import { useUnreadCount } from "@/hooks/useUnreadCount";

type TopBarProps = {
  tab: FeedTabId;
  onTabChange: (tab: FeedTabId) => void;
  style?: React.CSSProperties;
};

export function TopBar({ tab, onTabChange, style }: TopBarProps) {
  const unread = useUnreadCount().count;

  return (
    <header className="fn-topbar" style={style}>
      <Link href="/" className="fn-wm" aria-label="Getnayi home">
        getnayi
        <span className="fn-wm-dot" aria-hidden />
      </Link>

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

      <div className="fn-topbar-actions">
        <Link href="/search" className="fn-topbar-btn" aria-label="Search">
          <Search aria-hidden />
        </Link>
        <Link
          href="/activity"
          className="fn-topbar-btn fn-bell"
          aria-label={unread > 0 ? `Activity, ${unread} unread` : "Activity"}
        >
          <Bell aria-hidden />
          {unread > 0 && <span className="fn-bell-dot" aria-hidden />}
        </Link>
      </div>
    </header>
  );
}
