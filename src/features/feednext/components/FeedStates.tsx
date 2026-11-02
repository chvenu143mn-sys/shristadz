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
  // The upload action is a creator affordance, not a generic empty-state action.
  // It used to render for everyone: a normal user, a pending applicant or a
  // brand saw "Upload a video", clicked it, and was redirected to
  // /become-creator by the upload route. Show it only to a viewer the route
  // would actually admit (CREATOR/ADMIN, or a BRAND with an APPROVED creator
  // application  -  plan is irrelevant), and give everyone else honest copy
  // instead of a dead end.
  const showUpload = tab === "for-you" && canUpload;
  return (
    <div className="fn-state">
      <Video size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" style={{ marginBottom: 8 }} />
      <p className="fn-state-title" style={{ margin: 0 }}>
        No videos yet
      </p>
      <p className="fn-state-sub" style={{ margin: 0 }}>
        {tab === "following"
          ? "Follow some creators to see their videos here."
          : showUpload
            ? "Be the first to upload a product video."
            : "Check back soon  -  new product reviews are on the way."}
      </p>
      {showUpload ? (
        <Link href="/upload" className="fn-state-btn fn-state-btn--primary">
          <Compass size={16} strokeWidth={2} aria-hidden />
          Upload a video
        </Link>
      ) : tab === "following" ? (
        <Link href="/discover" className="fn-state-btn">
          <Compass size={16} strokeWidth={2} aria-hidden />
          Find creators
        </Link>
      ) : null}
    </div>
  );
}
