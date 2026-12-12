"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";

export function ProfileCompletionCard({
  hasAvatar,
  hasName,
  hasBio,
  hasPost,
  canUpload,
}: {
  hasAvatar: boolean;
  hasName: boolean;
  hasBio: boolean;
  hasPost: boolean;
  canUpload: boolean;
}) {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem("getnayi:profile-complete-dismissed") === "1";
    } catch {
      return false;
    }
  });
  const router = useRouter();
  const steps = [
    { done: hasAvatar, label: "Add avatar" },
    { done: hasName, label: "Set display name" },
    { done: hasBio, label: "Add bio" },
    // "Post first review" is a creator step: only an account the upload route
    // admits can ever complete it. Counting it for everyone else parked a
    // permanent, uncompletable step in front of a button that redirects away.
    ...(canUpload ? [{ done: hasPost, label: "Post first review" }] : []),
  ];
  const done = steps.filter((s) => s.done).length;
  if (done >= steps.length || dismissed) return null;
  const remaining = steps.filter((s) => !s.done);
  const pct = Math.round((done / steps.length) * 100);

  const go = () => {
    if (!hasAvatar || !hasName || !hasBio) router.push("/profile/edit");
    else if (canUpload) router.push("/upload");
  };

  return (
    <div className="pf-comp" role="status" aria-label={`Profile ${pct}% complete`}>
      <div className="pf-comp__top">
        <p className="pf-comp__t">Profile {pct}% complete</p>
        <button
          type="button"
          aria-label="Dismiss"
          className="pf-comp__x"
          onClick={() => {
            try {
              sessionStorage.setItem("getnayi:profile-complete-dismissed", "1");
            } catch {
              // Without storage the dismissal is session-scoped; the card returning later is acceptable, an unhandled throw is not.
            }
            setDismissed(true);
          }}
        >
          <X size={16} strokeWidth={2} />
        </button>
      </div>
      <div className="pf-comp__bar" aria-hidden>
        <div className="pf-comp__fill" style={{ transform: `scaleX(${pct / 100})`, width: "100%" }} />
      </div>
      <p className="pf-comp__sub">
        {remaining.length === 1 ? `1 step left: ${remaining[0].label}.` : `${remaining.length} steps left: ${remaining.map((s) => s.label).join(", ")}.`}
      </p>
      <button type="button" className="pf-comp__cta" onClick={go}>
        {hasAvatar && hasName && hasBio ? "Create your first review" : "Complete profile"}
      </button>
    </div>
  );
}
