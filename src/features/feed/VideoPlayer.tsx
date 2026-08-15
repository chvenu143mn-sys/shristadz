"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import Hls from "hls.js";
import { Volume2, VolumeX } from "lucide-react";

type VideoPlayerProps = {
  videoId: string;
  src: string | null;
  posterSrc: string | null;
  active: boolean;
  onReady: () => void;
  onError: (error: string) => void;
};

export function VideoPlayer({ videoId, src, posterSrc, active, onReady, onError }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const loadedRef = useRef(false);
  const mutedRef = useRef(true);
  const [muted, setMuted] = useState(true);

  const isHls = src?.includes(".m3u8") ?? false;

  const attachHls = useCallback((video: HTMLVideoElement, url: string) => {
    if (!Hls.isSupported()) {
      onError("HLS not supported in this browser");
      return;
    }

    const hls = new Hls({
      enableWorker: true,
      lowLatencyMode: false,
      backBufferLength: 90,
    });

    hls.loadSource(url);
    hls.attachMedia(video);

    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      loadedRef.current = true;
      onReady();
    });

    hls.on(Hls.Events.ERROR, (_event: any, data: any) => {
      if (data.fatal) {
        switch (data.type) {
          case Hls.ErrorTypes.NETWORK_ERROR:
            hls.startLoad();
            break;
          case Hls.ErrorTypes.MEDIA_ERROR:
            hls.recoverMediaError();
            break;
          default:
            hls.destroy();
            hlsRef.current = null;
            onError("Video playback error");
            break;
        }
      }
    });

    hlsRef.current = hls;
  }, [onReady, onError]);

  useEffect(() => {
    const video = videoRef.current;
    if (video) video.muted = muted;
  }, [muted]);
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    const cleanup = () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };

    if (active) {
      try {
        video.muted = mutedRef.current;
        video.playsInline = true;        
        if (isHls && Hls.isSupported()) {
          attachHls(video, src);
        } else if (isHls && video.canPlayType("application/vnd.apple.mpegurl")) {
          video.src = src;
          video.addEventListener("loadedmetadata", () => {
            loadedRef.current = true;
            onReady();
          });
        } else {
          video.src = src;
        }

        video.preload = "auto";

        const tryPlay = async () => {
          if (!loadedRef.current && !video.readyState) return;
          loadedRef.current = true;
          onReady();
          if (mutedRef.current) {
            video.muted = true;
          }
          try {
            await video.play();
          } catch (err) {
            console.warn("[Feed] Autoplay prevented:", err);
          }
        };

        if (video.readyState >= 2) {
          tryPlay();
        } else {
          video.addEventListener("loadeddata", tryPlay, { once: true });
          video.addEventListener("canplay", tryPlay, { once: true });
        }

        video.addEventListener("error", () => {
          onError("Failed to load video source");
        });
      } catch (err) {
        onError(String(err));
      }
    } else {
      video.pause();
      video.removeAttribute("src");
      video.load();
      cleanup();
    }

    return cleanup;
  }, [active, src, isHls, attachHls, onReady, onError]);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    setMuted((prev) => {
      const next = !prev;
      mutedRef.current = next;
      if (video) {
        video.muted = next;
        if (!next && video.paused) {
          video.play().catch(() => {});
        }
      }
      return next;
    });
  }, []);

  return (
    <>
      <video
        ref={videoRef}
        className="absolute inset-0 h-full w-full object-cover"
        playsInline
        loop
        muted={muted}
        aria-hidden
      >
        {posterSrc && <source src={posterSrc} type="image/webp" />}
      </video>
      {active && (
        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? "Unmute" : "Mute"}
          className="absolute right-3 z-chrome flex h-9 w-9 items-center justify-center rounded-full bg-black/30 backdrop-blur-sm text-white transition-colors"
          style={{ top: 84 }}
        >
          {muted ? <VolumeX size={18} strokeWidth={1.75} /> : <Volume2 size={18} strokeWidth={1.75} />}
        </button>
      )}
    </>
  );
}
