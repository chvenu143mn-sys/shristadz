"use client";

import Link from "next/link";
import { Compass, RotateCcw, Video } from "lucide-react";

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
      <img src="/illustrations/assets/error/error-generic.svg" alt="" width="100" height="100" aria-hidden="true" />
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

export function FeedEmptyState({ tab }: { tab: "for-you" | "following" }) {
  return (
    <div className="fn-state">
      <img src="/illustrations/assets/empty/empty-feed.svg" alt="" width="140" height="140" aria-hidden="true" style={{ marginBottom: 8 }} />
      <p className="fn-state-title" style={{ margin: 0 }}>
        No videos yet
      </p>
      <p className="fn-state-sub" style={{ margin: 0 }}>
        {tab === "following"
          ? "Follow some creators to see their videos here."
          : "Be the first to upload a product video."}
      </p>
      <Link href={tab === "following" ? "/discover" : "/upload"} className="fn-state-btn">
        <Compass size={16} strokeWidth={2} aria-hidden />
        {tab === "following" ? "Find creators" : "Upload a video"}
      </Link>
    </div>
  );
}
