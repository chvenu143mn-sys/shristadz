"use client";
import { VIDEO_CONTENT_TYPES, SKIN_TYPES, SKIN_CONCERNS, HAIR_CONCERNS, PRICE_BANDS } from "@/lib/constants";

export function AudienceSection({
  contentType,
  onContentTypeChange,
  skinTypes,
  onToggleSkinType,
  concerns,
  onToggleConcern,
  priceBand,
  onPriceBandChange,
}: {
  contentType: string;
  onContentTypeChange: (v: string) => void;
  skinTypes: string[];
  onToggleSkinType: (id: string) => void;
  concerns: string[];
  onToggleConcern: (id: string) => void;
  priceBand: string | null;
  onPriceBandChange: (v: string) => void;
}) {
  return (
    <section className="up-section">
      <h2 className="up-section-label">Who is this for?</h2>
      <p className="up-section-hint">Helps shoppers filter by skin, concern, and budget.</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div>
          <p className="up-label" style={{ marginBottom: 8 }}>Video type</p>
          <div className="up-chipRow">
            {VIDEO_CONTENT_TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onContentTypeChange(t.id)}
                aria-pressed={contentType === t.id}
                className={contentType === t.id ? "up-chip up-chip--active" : "up-chip"}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="up-label" style={{ marginBottom: 8 }}>Skin type shown</p>
          <div className="up-chipRow">
            {SKIN_TYPES.map((s) => {
              const active = skinTypes.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onToggleSkinType(s.id)}
                  aria-pressed={active}
                  className={active ? "up-chip up-chip--active" : "up-chip"}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <p className="up-label" style={{ marginBottom: 8 }}>Skin concerns (up to 3 total)</p>
          <div className="up-chipRow">
            {SKIN_CONCERNS.map((c) => {
              const active = concerns.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onToggleConcern(c.id)}
                  aria-pressed={active}
                  className={active ? "up-chip up-chip--active" : "up-chip"}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <p className="up-label" style={{ marginBottom: 8 }}>Hair concerns</p>
          <div className="up-chipRow">
            {HAIR_CONCERNS.map((c) => {
              const active = concerns.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onToggleConcern(c.id)}
                  aria-pressed={active}
                  className={active ? "up-chip up-chip--active" : "up-chip"}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <p className="up-label" style={{ marginBottom: 8 }}>Price band</p>
          <div className="up-chipRow">
            {PRICE_BANDS.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onPriceBandChange(b.id)}
                aria-pressed={priceBand === b.id}
                className={priceBand === b.id ? "up-chip up-chip--active" : "up-chip"}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
