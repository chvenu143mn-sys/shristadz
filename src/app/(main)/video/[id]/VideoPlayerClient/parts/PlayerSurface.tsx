"use client";

import type { RefObject } from "react";
import type { VideoPost } from "@/types";

type PlayerSurfaceProps = {
  post: VideoPost;
  videoRef: RefObject<HTMLVideoElement | null>;
  isMuted: boolean;
  videoError: boolean;
  videoReady: boolean;
  onToggleCreatorInfo: () => void;
  onVideoError: () => void;
  onVideoReady: () => void;
  onVideoProgress: (time: number, duration: number) => void;
  onRetry: () => void;
};

export function PlayerSurface({
  post,
  videoRef,
  isMuted,
  videoError,
  videoReady,
  onToggleCreatorInfo,
  onVideoError,
  onVideoReady,
  onVideoProgress,
  onRetry,
}: PlayerSurfaceProps) {
  return (
    <>
      {videoError ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={post.posterUrl || undefined} alt={post.caption} className="vp-poster" />
      ) : (
        <video
          ref={videoRef}
          className="vp-video"
          poster={post.posterUrl || undefined}
          onClick={onToggleCreatorInfo}
          autoPlay
          loop
          muted={isMuted}
          playsInline
          onError={() => {
            onVideoError();
          }}
          onCanPlay={() => onVideoReady()}
          onTimeUpdate={(e) => {
            const target = e.target as HTMLVideoElement;
            onVideoProgress(target.currentTime, target.duration);
          }}
          onLoadedMetadata={(e) => {
            const target = e.target as HTMLVideoElement;
            if (!isMuted && target.muted !== isMuted) {
              target.muted = isMuted;
            }
          }}
        />
      )}
      {!videoReady && !videoError && (
        <div className="vp-loading">
          <span className="vp-spinner" aria-hidden />
        </div>
      )}
      {videoError && (
        <button type="button" onClick={onRetry} className="vp-retry" aria-label="Tap to retry video">
          <span className="vp-retry-pill">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M1 4v6h6" />
              <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
            </svg>
            Tap to retry
          </span>
        </button>
      )}
    </>
  );
}
