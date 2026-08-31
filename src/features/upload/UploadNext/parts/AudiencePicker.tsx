"use client";
import { Globe, Users } from "lucide-react";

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
      <p className="up-section-hint">Who can watch this video. Applies to the video and its products.</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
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
              onClick={() => onAudienceChange(o.id)}
              aria-pressed={active}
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
