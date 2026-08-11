"use client";

import { useEffect, useCallback, useRef } from "react";

export function useActiveVideoController() {
  const playingRef = useRef<string | null>(null);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        playingRef.current = null;
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  const activateVideo = useCallback((videoId: string) => {
    if (playingRef.current && playingRef.current !== videoId) {
      window.dispatchEvent(new CustomEvent("feed-video-pause", { detail: { videoId: playingRef.current } }));
    }
    playingRef.current = videoId;
    window.dispatchEvent(new CustomEvent("feed-video-play", { detail: { videoId } }));
  }, []);

  const deactivateVideo = useCallback((videoId: string) => {
    if (playingRef.current === videoId) {
      playingRef.current = null;
    }
  }, []);

  return { activateVideo, deactivateVideo };
}
