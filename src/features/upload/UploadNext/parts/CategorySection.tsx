"use client";
import { ChevronDown, Globe, Users } from "lucide-react";
import { categories } from "../constants";

export function CategorySection({
  category,
  onCategoryChange,
  audience,
  onAudienceChange,
  moreOpen,
  onToggleMore,
}: {
  category: string;
  onCategoryChange: (v: string) => void;
  audience: "public" | "followers";
  onAudienceChange: (v: "public" | "followers") => void;
  moreOpen: boolean;
  onToggleMore: () => void;
}) {
  return (
    <section className="up-section">
      <h2 className="up-section-label">Category &amp; audience</h2>
      <button
        type="button"
        onClick={onToggleMore}
        aria-expanded={moreOpen}
        className="up-collapsibleBtn"
      >
        <span>{moreOpen ? "Hide options" : "Show options"}</span>
        <ChevronDown size={16} strokeWidth={1.75} className={moreOpen ? "up-chevronRot up-chevronRot--open" : "up-chevronRot"} />
      </button>
      {moreOpen && (
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 20 }}>
          <div>
            <p className="up-label" style={{ marginBottom: 8 }}>Category</p>
            <div className="up-chipRow">
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onCategoryChange(c.id)}
                  aria-pressed={c.id === category}
                  className={c.id === category ? "up-chip up-chip--active" : "up-chip"}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="up-label" style={{ marginBottom: 8 }}>Audience</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {(
                [
                  { id: "public", label: "Public", desc: "Anyone on Getnayi", icon: Globe },
                  { id: "followers", label: "Followers", desc: "Only your followers", icon: Users },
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
          </div>
        </div>
      )}
    </section>
  );
}
