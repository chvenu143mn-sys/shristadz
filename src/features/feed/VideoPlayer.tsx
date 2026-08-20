"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import Hls from "hls.js";
import { Volume2, VolumeX, Play, Pause } from "lucide-react";
import { getSoundPref, setSoundPref } from "./soundPref";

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
  const soundOnRef = useRef(false);
  const startedRef = useRef(false);
  const pausedByUserRef = useRef(false);
  const wasActiveRef = useRef(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [muted, setMuted] = useState(true);
  const [flash, setFlash] = useState<{ kind: "play" | "pause"; id: number } | null>(null);

  const isHls = src?.includes(".m3u8") ?? false;

  useEffect(() => {
    if (active && !wasActiveRef.current) {
      const soundOn = getSoundPref();
      soundOnRef.current = soundOn;
      setMuted(!soundOn);
      pausedByUserRef.current = false;
    }
    if (!active) startedRef.current = false;
    wasActiveRef.current = active;
  }, [active, videoId, src]);

  useEffect(() => () => {
    if (flashTimer.current) clearTimeout(flashTimer.current);
  }, []);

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
        video.muted = !soundOnRef.current;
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
          if (startedRef.current || !active || pausedByUserRef.current) return;
          startedRef.current = true;
          video.muted = !soundOnRef.current;
          try {
            await video.play();
          } catch (err) {
            if (soundOnRef.current) {
              // Browsers block autoplay with sound after refresh; retry muted.
              soundOnRef.current = false;
              setMuted(true);
              video.muted = true;
              try {
                await video.play();
              } catch {}
            } else {
              console.warn("[Feed] Autoplay prevented:", err);
            }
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

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const wasPaused = video.paused;
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(
      () => setFlash(null),
      600
    );
    setFlash({ kind: wasPaused ? "play" : "pause", id: Date.now() });
    if (wasPaused) {
      pausedByUserRef.current = false;
      video.play().catch(() => {});
    } else {
      pausedByUserRef.current = true;
      video.pause();
    }
  }, []);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    setMuted((prev) => {
      const next = !prev;
      soundOnRef.current = !next;
      setSoundPref(!next);
      if (video) {
        video.muted = next;
        if (!next && video.paused) {
          pausedByUserRef.current = false;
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
        poster={posterSrc ?? undefined}
        onClick={togglePlay}
        aria-hidden
      />
      {flash && (
        <div
          key={flash.id}
          className="pointer-events-none absolute inset-0 z-overlay flex items-center justify-center"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/40 text-white opacity-0 animate-feed-flash backdrop-blur-sm">
            {flash.kind === "play" ? <Play size={30} strokeWidth={1.5} fill="currentColor" /> : <Pause size={30} strokeWidth={1.5} fill="currentColor" />}
          </span>
        </div>
      )}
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
