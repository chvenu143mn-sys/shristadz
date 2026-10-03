"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { Pause, Play } from "lucide-react";
import { sendFeedEvents } from "../interactions";
import { recordVideoWatched } from "@/lib/pwa/engagement";
import { trackFirstWatch } from "@/services/analytics";

function currentDur(v: HTMLVideoElement | null): number | undefined {
  return v && Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration) : undefined;
}

type VideoSurfaceProps = {
  videoId: string;
  src: string | null;
  poster: string | null;
  captionSrc?: string | null;
  active: boolean;
  /** Only slides within the active window mount a real <video>; others show
   *  the poster image. Old/low-end phones cannot decode many HLS streams at
   *  once — this keeps scrolling smooth everywhere (TikTok mounts ~3). */
  shouldMount: boolean;
  soundOn: boolean;
  onAutoplayBlocked: () => void;
};

export function VideoSurface({ videoId, src, poster, captionSrc, active, shouldMount, soundOn, onAutoplayBlocked }: VideoSurfaceProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const startedRef = useRef(false);
  const pausedByUserRef = useRef(false);
  const blockedRef = useRef(false);
  const netRetryRef = useRef(0);
  const mediaRetryRef = useRef(0);
  const pctRef = useRef(0);
  const progressSentRef = useRef(false);
  const secAccRef = useRef(0);
  const lastTRef = useRef(0);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [flash, setFlash] = useState<{ kind: "play" | "pause"; id: number } | null>(null);
  const [failed, setFailed] = useState(false);

  const isHls = src?.includes(".m3u8") ?? false;
  const effectiveSoundOn = soundOn && !blockedRef.current;
  const watchedRef = useRef<string | null>(null);
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (active) {
      pausedByUserRef.current = false;
      blockedRef.current = false;
      pctRef.current = 0;
      progressSentRef.current = false;
      secAccRef.current = 0;
      lastTRef.current = 0;
      setFailed(false);
    } else {
      startedRef.current = false;
      const sec = Math.round(secAccRef.current);
      if ((!progressSentRef.current && pctRef.current > 0.02) || sec >= 1) {
        progressSentRef.current = true;
        secAccRef.current = 0;
        sendFeedEvents([
          {
            type: "progress",
            targetId: videoId,
            meta: {
              pct: Math.round(pctRef.current * 100),
              ...(sec >= 1 ? { sec, dur: currentDur(videoRef.current) } : {}),
            },
          },
        ]);
      }
    }
  }, [active, videoId]);

  // 10s watch-time heartbeat: credits seconds only while actually playing.
  // Server clamps each event to <=15s, so this can never outrun real time.
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      if (secAccRef.current < 2) return;
      const sec = Math.round(secAccRef.current);
      secAccRef.current = 0;
      trackFirstWatch(videoId);
      sendFeedEvents([
        {
          type: "progress",
          targetId: videoId,
          meta: { pct: Math.round(pctRef.current * 100), sec, dur: currentDur(videoRef.current) },
        },
      ]);
    }, 10_000);
    return () => clearInterval(id);
  }, [active, videoId]);

  useEffect(() => () => {
    if (flashTimer.current) clearTimeout(flashTimer.current);
  }, []);

  const attachHls = useCallback(
    (video: HTMLVideoElement, url: string) => {
      if (!Hls.isSupported()) {
        setFailed(true);
        return;
      }
      netRetryRef.current = 0;
      mediaRetryRef.current = 0;
      const hls = new Hls({ enableWorker: true, lowLatencyMode: false, backBufferLength: 90 });
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        const fail = () => {
          hls.destroy();
          hlsRef.current = null;
          setFailed(true);
        };
        switch (data.type) {
          case Hls.ErrorTypes.NETWORK_ERROR:
            if (netRetryRef.current < 3) {
              netRetryRef.current += 1;
              hls.startLoad();
            } else {
              fail();
            }
            break;
          case Hls.ErrorTypes.MEDIA_ERROR:
            if (mediaRetryRef.current < 2) {
              mediaRetryRef.current += 1;
              hls.recoverMediaError();
            } else {
              fail();
            }
            break;
          default:
            fail();
            break;
        }
      });
      hlsRef.current = hls;
    },
    []
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    const cleanup = () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };

    if (!active) {
      video.pause();
      video.removeAttribute("src");
      video.load();
      cleanup();
      return cleanup;
    }
    if (!shouldMount) return;

    video.muted = !effectiveSoundOn;
    video.playsInline = true;
    video.preload = "auto";

    if (isHls && Hls.isSupported()) {
      attachHls(video, src);
    } else {
      video.src = src;
    }

    const tryPlay = async () => {
      if (startedRef.current || pausedByUserRef.current) return;
      startedRef.current = true;
      if (reducedMotionRef.current) return;
      try {
        await video.play();
        if (watchedRef.current !== videoId) {
          watchedRef.current = videoId;
          recordVideoWatched();
        }
      } catch {
        if (!blockedRef.current && effectiveSoundOn) {
          blockedRef.current = true;
          video.muted = true;
          try {
            await video.play();
            onAutoplayBlocked();
          } catch {}
        }
      }
    };

    if (video.readyState >= 2) {
      tryPlay();
    } else {
      video.addEventListener("loadeddata", tryPlay, { once: true });
      video.addEventListener("canplay", tryPlay, { once: true });
    }

    const onTimeUpdate = () => {
      const t = video.currentTime;
      if (video.duration > 0) pctRef.current = t / video.duration;
      const d = t - lastTRef.current;
      // timeupdate fires ~4Hz; delta >6s means stall/seek/loop — don't credit it.
      if (!video.paused && d > 0 && d <= 6) secAccRef.current += d;
      lastTRef.current = t; // loop reset: currentTime drops to 0, next delta starts fresh
    };
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("error", () => setFailed(true));

    return () => {
      video.removeEventListener("timeupdate", onTimeUpdate);
      cleanup();
    };
  }, [active, src, isHls, effectiveSoundOn, attachHls, onAutoplayBlocked]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !active) return;
    video.muted = !effectiveSoundOn;
    if (effectiveSoundOn && video.paused && !pausedByUserRef.current) {
      video.play().catch(() => {});
    }
  }, [effectiveSoundOn, active]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const wasPaused = video.paused;
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 620);
    setFlash({ kind: wasPaused ? "play" : "pause", id: Date.now() });
    if (wasPaused) {
      pausedByUserRef.current = false;
      video.play().catch(() => {});
    } else {
      pausedByUserRef.current = true;
      video.pause();
    }
  }, []);

  return (
    <>
      {shouldMount ? (
        <video
          ref={videoRef}
          className="fn-video"
          playsInline
          loop
          muted
          poster={poster ?? undefined}
          onClick={togglePlay}
          aria-hidden
        >
          {captionSrc && (
            <track kind="captions" src={captionSrc} srcLang="en" label="English" default={false} />
          )}
        </video>
      ) : poster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt="" className="fn-video" aria-hidden />
      ) : (
        <div className="fn-video" style={{ background: "var(--fn-surface-2)" }} aria-hidden />
      )}
      {failed && shouldMount && (
        <div className="fn-video-fallback">
          {poster && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={poster} alt="" className="fn-loading-poster" />
          )}
          <span>Video unavailable</span>
        </div>
      )}
      {flash && (
        <div key={flash.id} className="fn-flash">
          <span className="fn-flash-badge">
            {flash.kind === "play" ? (
              <Play size={28} strokeWidth={1.5} fill="currentColor" />
            ) : (
              <Pause size={28} strokeWidth={1.5} fill="currentColor" />
            )}
          </span>
        </div>
      )}
    </>
  );
}
