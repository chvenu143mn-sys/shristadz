"use client";
import { Captions, X } from "lucide-react";

export function CaptionUploadSection({
  captionFile,
  onPick,
  onClear,
}: {
  captionFile: File | null;
  onPick: () => void;
  onClear: () => void;
}) {
  return (
    <section className="up-section">
      <h2 className="up-section-label">Captions</h2>
      <p className="up-section-hint">Optional · makes your review accessible and readable on mute</p>
      {captionFile ? (
        <div className="up-coverRow">
          <div
            className="up-coverThumb"
            style={{ display: "flex", alignItems: "center", justifyContent: "center", background: "var(--up-surface-2)" }}
            aria-hidden
          >
            <Captions size={20} strokeWidth={1.75} style={{ color: "var(--up-ink-2)" }} />
          </div>
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 13, fontWeight: 500, color: "var(--up-ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {captionFile.name}
            </span>
            <span style={{ fontSize: 12, color: "var(--up-ink-3)" }}>
              {(captionFile.size / 1024).toFixed(0)}KB · {captionFile.name.toLowerCase().endsWith(".srt") ? "will convert to WebVTT" : "WebVTT"}
            </span>
          </div>
          <button type="button" onClick={onClear} className="up-btn up-btn--secondary up-btn--pill" aria-label="Remove caption file">
            <X size={14} strokeWidth={1.75} />
            Remove
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onPick}
          className="up-card up-card--dashed up-card--hover"
          style={{ width: "100%", minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "14px 14px", cursor: "pointer" }}
        >
          <Captions size={16} strokeWidth={1.75} style={{ color: "var(--up-ink-2)" }} />
          <span style={{ fontSize: 13, fontWeight: 500, color: "var(--up-ink-2)" }}>Add captions (.vtt or .srt)</span>
        </button>
      )}
    </section>
  );
}
