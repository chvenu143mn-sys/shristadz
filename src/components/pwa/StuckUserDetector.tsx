"use client";

import { useEffect } from "react";
import { MessageSquareQuote, RotateCcw, X } from "lucide-react";
import { Button, IconButton } from "@/lib/ui/Button";
import { useStuckDetection } from "@/hooks/useStuckDetection";
import "@/features/pwa/pwa.css";

/**
 * App-wide stuck-user prompt. Mounted once in the root layout; renders nothing
 * until useStuckDetection surfaces a prompt (feed/playback/focus are excluded
 * there, so this never appears over calm video watching).
 */
export function StuckUserDetector() {
  const { stuck, dismiss, report } = useStuckDetection();

  // WAI-ARIA alertdialog: focus lands on the primary action, Escape dismisses
  // (the prompt only appears when nothing else has focus  -  detection is idle).
  useEffect(() => {
    if (!stuck) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        report("dismiss");
        dismiss();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [stuck, dismiss, report]);

  if (!stuck) return null;

  return (
    <div className="stuck-card" role="alertdialog" aria-label="Seem stuck?">
      <div className="stuck-cardHead">
        <p className="stuck-cardTitle">Seem stuck?</p>
        <IconButton label="Dismiss" size={44} className="stuck-cardClose" onClick={() => { report("dismiss"); dismiss(); }}>
          <X size={16} />
        </IconButton>
      </div>
      <p className="stuck-cardBody">
        Nothing has happened for a while on <span className="stuck-cardPath">{stuck.path}</span>. Want to reload, or
        tell us what went wrong?
      </p>
      <div className="stuck-cardActions">
        {/* No autoFocus: this card is a non-modal idle prompt and must never
            yank focus away from whatever the user mid-typed or was about to
            tap. Escape (below) and the visible controls are enough. */}
        <Button
          onClick={() => {
            try { sessionStorage.setItem("gn_stuck_acked", "1"); } catch {}
            report("reload");
            window.location.reload();
          }}
        >
          <RotateCcw size={15} strokeWidth={2} />
          Reload page
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            report("feedback");
            window.location.href = `mailto:support@getnayi.com?subject=${encodeURIComponent("Feedback - stuck on " + stuck.path)}`;
            dismiss();
          }}
        >
          <MessageSquareQuote size={15} strokeWidth={2} />
          Send feedback
        </Button>
      </div>
    </div>
  );
}
