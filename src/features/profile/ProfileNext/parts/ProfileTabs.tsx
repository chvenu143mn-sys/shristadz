"use client";
import { Bookmark, Grid3x3, Heart } from "lucide-react";
import { PROFILE_TABS, type TabId } from "../types";

type ProfileTabsProps = {
  tab: TabId;
  onSelect: (tab: TabId) => void;
};

const TAB_ICONS = {
  posts: Grid3x3,
  liked: Heart,
  saved: Bookmark,
} as const;

export function ProfileTabs({ tab, onSelect }: ProfileTabsProps) {
  return (
    <nav className="pf-tabs" aria-label="Profile sections" role="tablist">
      {PROFILE_TABS.map((t) => {
        const Icon = TAB_ICONS[t.id];
        const active = tab === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-controls="pf-tab-panel"
            onClick={() => onSelect(t.id)}
            className={`pf-tab ${active ? "is-on" : ""}`}
            aria-selected={active}
          >
            <Icon aria-hidden />
            {t.label}
          </button>
        );
      })}
    </nav>
  );
}
