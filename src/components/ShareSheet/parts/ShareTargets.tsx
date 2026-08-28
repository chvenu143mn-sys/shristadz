"use client";

import type { ShareTarget } from "../lib/shareTargets";

type ShareTargetsProps = {
  shareTargets: ShareTarget[];
  onPick: (target: ShareTarget) => void;
};

export function ShareTargets({ shareTargets, onPick }: ShareTargetsProps) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", columnGap: 8, rowGap: 20 }}>
      {shareTargets.map((t) => (
        <button key={t.id} type="button" onClick={() => onPick(t)} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, background: "transparent", border: 0, cursor: "pointer" }}>
          <span className="ui-share-icon">{t.icon}</span>
          <span style={{ fontSize: 11, color: "rgba(255,255,255,.48)" }}>{t.label}</span>
        </button>
      ))}
    </div>
  );
}
