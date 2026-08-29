"use client";
import { Loader2 } from "lucide-react";

export function PublishFooter({
  error,
  canPublish,
  publishing,
  ctaLabel,
  productCount,
  phase,
  progress,
  onPublish,
}: {
  error: string | null;
  canPublish: boolean;
  publishing: boolean;
  ctaLabel: string;
  productCount: number;
  phase: string;
  progress: number | null;
  onPublish: () => void;
}) {
  return (
    <div style={{ paddingTop: 24, paddingBottom: 8 }}>
      {error && <p className="up-error" style={{ marginBottom: 8 }}>{error}</p>}
      <button
        type="button"
        disabled={!canPublish}
        onClick={onPublish}
        className="up-btn up-btn--primary up-btn--full"
        style={{ height: 44, minHeight: 44 }}
      >
        {publishing && <Loader2 size={16} strokeWidth={1.75} className="animate-spin" style={{ animation: "spin 0.9s linear infinite" }} />}
        {ctaLabel}
      </button>
      {publishing && <p className="up-hint">Reviews are checked before they go live in the feed.</p>}
      {productCount === 0 && <p className="up-hint">Add at least one product with your photo to post.</p>}
      {phase === "uploading" && progress != null && (
        <div className="up-progress" aria-label={`Upload ${progress}%`}>
          <div className="up-progressFill" style={{ width: `${progress}%` }} />
        </div>
      )}
    </div>
  );
}
