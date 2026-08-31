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
      <div style={{ width: 64, height: 64, borderRadius: 16, display: "grid", placeItems: "center", background: "#111318", border: "1px solid rgba(255,255,255,.08)", marginBottom: 8 }} aria-hidden>
        <Video size={28} strokeWidth={1.75} style={{ color: "rgba(255,255,255,0.56)" }} />
      </div>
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
