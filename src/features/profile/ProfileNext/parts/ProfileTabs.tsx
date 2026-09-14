"use client";
import type { TabId } from "../types";

type ProfileTabsProps = {
  tab: TabId;
  onSelect: (tab: TabId) => void;
};

export function ProfileTabs({ tab, onSelect }: ProfileTabsProps) {
  return (
    <nav className="pf-tabs" aria-label="Profile sections" role="tablist">
      <button
        type="button"
        role="tab"
        aria-controls="pf-tab-panel"
        onClick={() => onSelect("posts")}
        className={tab === "posts" ? "pf-tab active" : "pf-tab"}
        aria-selected={tab === "posts"}
      >
        Posts
        {tab === "posts" && <span className="pf-tabIndicator" />}
      </button>
      <button
        type="button"
        role="tab"
        aria-controls="pf-tab-panel"
        onClick={() => onSelect("liked")}
        className={tab === "liked" ? "pf-tab active" : "pf-tab"}
        aria-selected={tab === "liked"}
      >
        Liked
        {tab === "liked" && <span className="pf-tabIndicator" />}
      </button>
      <button
        type="button"
        role="tab"
        aria-controls="pf-tab-panel"
        onClick={() => onSelect("saved")}
        className={tab === "saved" ? "pf-tab active" : "pf-tab"}
        aria-selected={tab === "saved"}
      >
        Saved
        {tab === "saved" && <span className="pf-tabIndicator" />}
      </button>
    </nav>
  );
}
