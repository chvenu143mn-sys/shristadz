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
  blocker,
  onPublish,
}: {
  error: string | null;
  canPublish: boolean;
  publishing: boolean;
  ctaLabel: string;
  productCount: number;
  phase: string;
  progress: number | null;
  blocker: string | null;
  onPublish: () => void;
}) {
  const blocked = !canPublish && !publishing;
  return (
    <div style={{ paddingTop: 24, paddingBottom: 8 }}>
      {error && (
        <p className="up-error" role="alert" style={{ marginBottom: 8 }}>
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={publishing}
        aria-disabled={blocked}
        title={blocked && blocker ? blocker : undefined}
        onClick={onPublish}
        className="up-btn up-btn--primary up-btn--full"
        style={{ height: 44, minHeight: 44, opacity: blocked ? 0.55 : undefined }}
      >
        {publishing && <Loader2 size={16} strokeWidth={1.75} className="animate-spin" style={{ animation: "spin 0.9s linear infinite" }} />}
        {ctaLabel}
      </button>
      {blocked && blocker ? (
        <p className="up-hint" role="status">
          {blocker}
        </p>
      ) : productCount === 0 ? (
        <p className="up-hint">Add at least 1 product with your photo to post.</p>
      ) : null}
      {phase === "uploading" && progress != null && (
        <div className="up-progress" aria-label={`Upload ${progress}%`}>
          <div className="up-progressFill" style={{ transform: `scaleX(${progress / 100})`, width: "100%" }} />
        </div>
      )}
      {phase === "uploading" && (
        <p className="up-hint" role="status">
          Upload resumes automatically if your connection drops. Keep this screen open.
        </p>
      )}
    </div>
  );
}
