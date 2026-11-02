"use client";

import { Check } from "lucide-react";

const GLYPHS = ["✦", "❋", "≈"];

const MODES = [
  { path: "user", title: "Explore & discover deals", body: "Watch real videos & discover curated deals" },
  { path: "creator", title: "Create & earn", body: "Post video reviews & build your audience" },
  { path: "brand", title: "Feature your brand on Deals", body: "Buy display slots to showcase your products" },
] as const;

export default function IntentScreen({
  tunedFor,
  handle,
  selected,
  onSelect,
}: {
  tunedFor: string[];
  handle?: string;
  selected: "user" | "creator" | "brand";
  onSelect: (path: "user" | "creator" | "brand") => void;
}) {
  const name = (handle ?? "").replace(/^@/, "") || "you";

  return (
    <section className="au-onbScreen" data-testid="ob-intent">
      {tunedFor.length > 0 ? (
        <div className="au-onbVip">
          <div className="au-onbVipTop">
            <span className="au-onbVipId">
              <span className="au-onbVipAva" aria-hidden="true">
                {name.charAt(0).toUpperCase()}
              </span>
              <span className="au-onbVipHandle">@{name}</span>
            </span>
            <span className="au-onbVipReady">
              <Check size={9} strokeWidth={3.5} /> Feed Ready
            </span>
          </div>
          <p className="au-onbVipLabel">Your personalized discovery feed:</p>
          <div className="au-onbVipChips">
            {tunedFor.map((t, i) => (
              <span key={t} className="au-onbVipChip">
                <span className="au-onbVipGlyph" aria-hidden="true">
                  {GLYPHS[i % GLYPHS.length]}
                </span>
                {t}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <p className="au-onbPayEmpty">Your feed is ready to explore.</p>
      )}
      <h2 className="au-onbModeHead">Choose your starting mode:</h2>
      <div className="au-onbModes">
        {MODES.map((m, i) => (
          <button
            key={m.path}
            type="button"
            data-testid={`ob-mode-${i}`}
            className={selected === m.path ? "au-onbMode au-onbMode--sel" : "au-onbMode"}
            aria-pressed={selected === m.path}
            onClick={() => onSelect(m.path)}
          >
            <span className="au-onbModeTx">
              <span className="au-onbModeTitle">{m.title}</span>
              <span className="au-onbModeBody">{m.body}</span>
            </span>
            <span className="au-onbModeCheck" aria-hidden="true">
              {selected === m.path ? <Check size={10} strokeWidth={3.5} /> : null}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
