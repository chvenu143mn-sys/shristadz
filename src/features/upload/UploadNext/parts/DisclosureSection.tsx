"use client";
import { Check } from "lucide-react";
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
      <div className="up-rows" role="radiogroup" aria-label="Disclosure">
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
              className="up-toggle-row"
            >
              <span className="up-toggle-row__id">
                <span className="up-toggle-row__icon">
                  <Icon size={15} strokeWidth={1.9} aria-hidden />
                </span>
                <span className="up-toggle-row__text">
                  <span className="up-toggle-row__name">{o.label}</span>
                  <span className="up-toggle-row__desc">{o.desc}</span>
                </span>
              </span>
              <span className="up-toggle-row__check">{active ? <Check size={11} aria-hidden /> : null}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
