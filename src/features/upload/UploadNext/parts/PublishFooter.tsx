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
    <div className="up-submit">
      {error ? (
        <p className="up-error" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        disabled={publishing}
        aria-disabled={blocked}
        title={blocked && blocker ? blocker : undefined}
        onClick={onPublish}
        className="up-btn up-btn--primary up-btn--block"
      >
        {publishing ? <Loader2 size={15} strokeWidth={2} className="animate-spin" aria-hidden /> : null}
        {ctaLabel}
      </button>
      {blocked && blocker ? (
        <p className="up-hint" role="status">
          {blocker}
        </p>
      ) : productCount === 0 ? (
        <p className="up-hint">Add at least 1 product with your photo to post.</p>
      ) : null}
      {phase === "uploading" && progress != null ? (
        <div className="up-uploadbar" aria-label={`Upload ${progress}%`}>
          <i style={{ transform: `scaleX(${progress / 100})` }} />
        </div>
      ) : null}
      {phase === "uploading" ? (
        <p className="up-hint" role="status">
          Upload resumes automatically if your connection drops. Keep this screen open.
        </p>
      ) : null}
    </div>
  );
}
