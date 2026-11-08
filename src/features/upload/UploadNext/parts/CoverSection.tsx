"use client";
import { Camera } from "lucide-react";

export function CoverSection({
  coverPreview,
  onPickCover,
}: {
  coverPreview: string | null;
  onPickCover: () => void;
}) {
  return (
    <section className="up-section">
      <h2 className="up-section-label">Cover</h2>
      <p className="up-section-hint">Video thumbnail</p>
      {coverPreview ? (
        <div className="up-coverRow">
          <div className="up-coverThumb">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img loading="lazy" decoding="async" src={coverPreview} alt="" />
          </div>
          <button type="button" onClick={onPickCover} className="up-btn up-btn--secondary up-btn--pill">
            <Camera size={14} strokeWidth={1.75} />
            Change cover
          </button>
        </div>
      ) : (
        <button type="button" onClick={onPickCover} className="up-card up-card--dashed up-card--hover" style={{ width: "100%", minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "14px 14px", cursor: "pointer" }}>
          <Camera size={16} strokeWidth={1.75} style={{ color: "var(--up-ink-2)" }} />
          <span style={{ fontSize: 13, fontWeight: 500, color: "var(--up-ink-2)" }}>Add cover</span>
        </button>
      )}
    </section>
  );
}
