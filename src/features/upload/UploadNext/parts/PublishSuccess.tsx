"use client";

import { useEffect } from "react";
import { Check } from "lucide-react";

type PublishSuccessProps = {
  onDone: () => void;
  delay?: number;
};

export function PublishSuccess({ onDone, delay = 1600 }: PublishSuccessProps) {
  useEffect(() => {
    const t = setTimeout(onDone, delay);
    return () => clearTimeout(t);
  }, [onDone, delay]);

  return (
    <div className="up-successOverlay" role="status" aria-live="polite">
      <div className="up-successCard">
        <span className="up-successBadge">
          <Check size={30} strokeWidth={2.4} aria-hidden />
        </span>
        <h2 className="up-successTitle">Sent for review</h2>
        <p className="up-successSub">Your video is queued. It goes live after a quick check.</p>
        <span className="up-successHint">Taking you to your feed…</span>
      </div>
    </div>
  );
}
