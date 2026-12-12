"use client";
import { Check, Globe, Users } from "lucide-react";

export function AudiencePicker({
  audience,
  onAudienceChange,
}: {
  audience: "public" | "followers";
  onAudienceChange: (v: "public" | "followers") => void;
}) {
  return (
    <section className="up-section">
      <h2 className="up-section-label">Audience</h2>
      <div className="up-rows" role="radiogroup" aria-label="Audience">
        {(
          [
            { id: "public", label: "Public", desc: "Anyone on Getnayi", icon: Globe },
            { id: "followers", label: "Followers only", desc: "Only your followers can watch", icon: Users },
          ] as const
        ).map((o) => {
          const Icon = o.icon;
          const active = audience === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onAudienceChange(o.id)}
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
