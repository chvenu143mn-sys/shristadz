"use client";

import type { RefObject } from "react";
import type { VideoPost } from "@/types";

type PlayerSurfaceProps = {
  post: VideoPost;
  videoRef: RefObject<HTMLVideoElement | null>;
  isMuted: boolean;
  videoError: boolean;
  videoReady: boolean;
  captionSrc?: string | null;
  onVideoError: () => void;
  onVideoReady: () => void;
  onVideoProgress: (time: number, duration: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onRetry: () => void;
};

export function PlayerSurface({
  post,
  videoRef,
  isMuted,
  videoError,
  videoReady,
  captionSrc,
  onVideoError,
  onVideoReady,
  onVideoProgress,
  onPlayingChange,
  onRetry,
}: PlayerSurfaceProps) {
  return (
    <>
      {videoError ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          loading="lazy"
          decoding="async"
          src={post.posterUrl || undefined}
          alt={post.caption ?? ""}
          className="vp-poster"
        />
      ) : (
        // eslint-disable-next-line jsx-a11y/media-has-caption -- the caption track is conditional on captionSrc
        <video
          ref={videoRef}
          className="vp-stage__video"
          preload="metadata"
          poster={post.posterUrl || undefined}
          aria-label={post.caption ? `Video: ${post.caption}` : "Video"}
          tabIndex={-1}
          aria-hidden="true"
          autoPlay
          loop
          muted={isMuted}
          playsInline
          crossOrigin="anonymous"
          onError={() => onVideoError()}
          onLoadedData={() => onVideoReady()}
          onPlay={() => onPlayingChange(true)}
          onPause={() => onPlayingChange(false)}
          onTimeUpdate={(e) => {
            const target = e.currentTarget;
            onVideoProgress(target.currentTime, target.duration);
          }}
        >
          {captionSrc && (
            // No CC control exists on this surface, so `default={false}` made the
            // captions unreachable (WCAG 1.2.2). Ship them on when present.
            <track kind="captions" src={captionSrc} srcLang="en" label="English" default />
          )}
        </video>
      )}
      {!videoReady && !videoError && (
        <div className="vp-loading" aria-hidden>
          <span className="vp-spinner" />
        </div>
      )}
      {videoError && (
        <button type="button" onClick={onRetry} className="vp-retry" aria-label="Tap to retry video">
          <span className="vp-retry-pill">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden
            >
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
