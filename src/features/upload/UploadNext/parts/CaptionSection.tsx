"use client";

export function CaptionSection({ caption, onCaptionChange }: { caption: string; onCaptionChange: (v: string) => void }) {
  return (
    <section className="up-section">
      <h2 className="up-section-label">Your verdict · Caption</h2>
      <p className="up-section-hint">What is the video about? The per-product Good for / Skip if is inside each product.</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="up-field">
          <label className="up-label">Caption — what is this video?</label>
          <textarea
            value={caption}
            onChange={(e) => onCaptionChange(e.target.value)}
            placeholder="Name it plainly — what did you test, and what should viewers know?"
            maxLength={280}
            rows={3}
            aria-label="Caption"
            className="up-textarea"
          />
          <div className="up-counter">{caption.length}/280</div>
        </div>
      </div>
    </section>
  );
}
