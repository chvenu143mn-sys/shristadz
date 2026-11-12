"use client";
import { PROFILE_TABS, type TabId } from "../types";

type ProfileTabsProps = {
  tab: TabId;
  onSelect: (tab: TabId) => void;
};

export function ProfileTabs({ tab, onSelect }: ProfileTabsProps) {
  return (
    <nav className="pf-tabs" aria-label="Profile sections" role="tablist">
      {PROFILE_TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-controls="pf-tab-panel"
          onClick={() => onSelect(t.id)}
          className={tab === t.id ? "pf-tab active" : "pf-tab"}
          aria-selected={tab === t.id}
        >
          {t.label}
          {tab === t.id && <span className="pf-tabIndicator" />}
        </button>
      ))}
    </nav>
  );
}
