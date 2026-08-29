"use client";
import { disclosureOptions } from "../constants";
import type { Disclosure } from "../types";

export function DisclosureSection({
  disclosure,
  onDisclosureChange,
}: {
  disclosure: string;
  onDisclosureChange: (v: Disclosure) => void;
}) {
  return (
    <section className="up-section">
      <h2 className="up-section-label">How did you get it?</h2>
      <p className="up-section-hint">Shown on your review for viewer trust.</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }} role="radiogroup" aria-label="Disclosure">
        {disclosureOptions.map((o) => {
          const Icon = o.icon;
          const active = disclosure === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onDisclosureChange(o.id)}
              className={active ? "up-cardRow up-cardRow--active" : "up-cardRow"}
            >
              <span className="up-cardRow-left">
                <span className={active ? "up-iconCircle up-iconCircle--active" : "up-iconCircle"}>
                  <Icon size={18} strokeWidth={1.75} />
                </span>
                <span style={{ display: "flex", flexDirection: "column" }}>
                  <span className="up-cardTitle">{o.label}</span>
                  <span className="up-cardSub">{o.desc}</span>
                </span>
              </span>
              <span className={active ? "up-radioCircle up-radioCircle--on" : "up-radioCircle"}>
                {active && <span className="up-radioDot" />}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
