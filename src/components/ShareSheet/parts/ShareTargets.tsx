"use client";

import { ChevronRight } from "lucide-react";
import type { ShareTarget } from "../lib/shareTargets";

type ShareTargetsProps = {
  shareTargets: ShareTarget[];
  onPick: (target: ShareTarget) => void;
};

export function ShareTargets({ shareTargets, onPick }: ShareTargetsProps) {
  return (
    <div className="share-list">
      {shareTargets.map((t) => (
        <button key={t.id} type="button" onClick={() => onPick(t)} className={`share-row${t.id === "copy" ? " share-row--accent" : ""}`}>
          <span className="share-row__ic">{t.icon}</span>
          <span className="share-row__id">
            <b>{t.label}</b>
            <span>{t.hint}</span>
          </span>
          <span className="share-row__go" aria-hidden="true">
            <ChevronRight size={16} strokeWidth={2} />
          </span>
        </button>
      ))}
    </div>
  );
}
