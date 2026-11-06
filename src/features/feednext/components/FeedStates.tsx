"use client";

import Link from "next/link";
import { Compass, RotateCcw, TriangleAlert, Video } from "lucide-react";

export function FeedLoadingState({ poster }: { poster?: string | null }) {
  return (
    <div className="fn-state" role="status" aria-label="Loading feed">
      {poster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt="" className="fn-loading-poster" />
      ) : null}
      <div className="fn-spinner" />
    </div>
  );
}

export function FeedErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="fn-state">
      <TriangleAlert size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
      <p className="fn-state-title" style={{ margin: 0 }}>
        Couldn&apos;t load videos
      </p>
      <p className="fn-state-sub" style={{ margin: 0 }}>
        {message}
      </p>
      <button type="button" className="fn-state-btn" onClick={onRetry}>
        <RotateCcw size={16} strokeWidth={2} aria-hidden />
        Retry
      </button>
    </div>
  );
}

export function FeedEmptyState({
  tab,
  canUpload,
}: {
  tab: "for-you" | "following";
  canUpload: boolean;
}) {
  const plan = feedEmptyPlan(tab, canUpload);
  return (
    <div className="fn-state">
      <Video size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" style={{ marginBottom: 8 }} />
      <p className="fn-state-title" style={{ margin: 0 }}>
        No videos yet
      </p>
      <p className="fn-state-sub" style={{ margin: 0 }}>
        {plan.sub}
      </p>
      {plan.href ? (
        <Link href={plan.href} className={`fn-state-btn${plan.primary ? " fn-state-btn--primary" : ""}`}>
          <Compass size={16} strokeWidth={2} aria-hidden />
          {plan.label}
        </Link>
      ) : null}
    </div>
  );
}

/**
 * Pure copy/action selection for the feed empty state. Kept as a pure function
 * so the per-tab, permission-aware contract is unit-testable without rendering.
 */
export function feedEmptyPlan(tab: "for-you" | "following", canUpload: boolean): {
  sub: string;
  label: string | null;
  href: string | null;
  primary: boolean;
} {
  if (tab === "following") {
    return {
      sub: "Follow some creators to see their videos here.",
      label: "Find creators",
      href: "/discover",
      primary: false,
    };
  }
  if (canUpload) {
    return {
      sub: "Be the first to upload a product video.",
      label: "Upload a video",
      href: "/upload",
      primary: true,
    };
  }
  return {
    sub: "New product reviews are on the way.",
    label: "See trending videos",
    href: "/trending",
    primary: false,
  };
}
