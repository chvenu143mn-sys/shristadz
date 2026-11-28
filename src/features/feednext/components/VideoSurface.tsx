"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Captions, Pause, Play } from "lucide-react";
import { sendFeedEvents } from "../interactions";
import { recordVideoWatched } from "@/lib/pwa/engagement";
import { trackFirstWatch, trackEvent } from "@/services/analytics";
import { createPlaybackMetrics, REBUFFER_EVENT_THRESHOLD_MS } from "../playback/PlaybackMetrics";
import { reportForwardBuffer, reportPlayback } from "../preload/playback-state";
import { useNetworkQuality } from "../preload/useNetworkQuality";
import { createHlsSession, type HlsFatalResult, type HlsSession } from "../playback/PlaybackManager";
import { hlsConfigForNetwork } from "@/lib/hls-config";

const FORWARD_BUFFER_TARGET_SECONDS = 8;

function currentDur(v: HTMLVideoElement | null): number | undefined {
  return v && Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration) : undefined;
}

type VideoSurfaceProps = {
  videoId: string;
  src: string | null;
  fastStartUrl?: string | null;
  fastStartFallbackUrl?: string | null;
  poster: string | null;
  captionSrc?: string | null;
  /** Accessible name for the <video> element (creator caption). */
  label?: string | null;
  active: boolean;
  /** Only slides within the active window mount a real <video>; others show
   *  the poster image. Old/low-end phones cannot decode many HLS streams at
   *  once  -  this keeps scrolling smooth everywhere (TikTok mounts ~3). */
  shouldMount: boolean;
  /** Attach this slide's source without playing (TikTok-style next-video
   *  preheat) so the flip to active starts from a warm player. Gated by
   *  shouldPreloadNext in FeedSnap; never plays on its own. */
  preheat?: boolean;
  soundOn: boolean;
  onAutoplayBlocked: () => void;
};

export function VideoSurface({ videoId, src, fastStartUrl, fastStartFallbackUrl, poster, captionSrc, label, active, shouldMount, preheat, soundOn, onAutoplayBlocked }: VideoSurfaceProps) {
  const candidates = [fastStartUrl, fastStartFallbackUrl, src].filter((u): u is string => Boolean(u));
  const [sourceIndex, setSourceIndex] = useState(0);
  const source = candidates[Math.min(sourceIndex, candidates.length - 1)] ?? src;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<HlsSession | null>(null);
  const attachedSourceRef = useRef<string | null>(null);
  const pendingAttachRef = useRef(false);
  const { network } = useNetworkQuality();
  // Playback metrics are anchored at the engagement (active flip), not at
  // mount: firstFrameMs measures from when the slide became the active one,
  // so preheat lead time is not counted as cold-start latency.
  const metricsRef = useRef(createPlaybackMetrics());
  const firstFrameSentRef = useRef(false);
  const stallSentRef = useRef(false);
  const reportedErrorRef = useRef(false);
  const videoStartSentRef = useRef(false);
  const engagedSrcRef = useRef<string | null>(null);
  const startedRef = useRef(false);
  const pausedByUserRef = useRef(false);
  const blockedRef = useRef(false);
  const pctRef = useRef(0);
  const progressSentRef = useRef(false);
  const secAccRef = useRef(0);
  const lastTRef = useRef(0);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [flash, setFlash] = useState<{ kind: "play" | "pause"; id: number } | null>(null);
  const [failed, setFailed] = useState(false);
  // Buffering: true from attach until the first playable frame, and during
  // any mid-playback stall. Previously a stall showed a frozen frame with no
  // affordance  -  the spinner is the only new UI.
  const [buffering, setBuffering] = useState(false);
  // Captions ship on by default when a track exists (WCAG 1.2.2), so the toggle
  // starts in the same state the browser puts the track in.
  const [ccOn, setCcOn] = useState(() => Boolean(captionSrc));

  const isHls = source?.includes(".m3u8") ?? false;
  useEffect(() => setSourceIndex(0), [src]);
  const soundOnRef = useRef(soundOn);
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
    soundOnRef.current = soundOn;
  }, [soundOn]);

  useEffect(() => {
    if (active) {
      pausedByUserRef.current = false;
      blockedRef.current = false;
      pctRef.current = 0;
      progressSentRef.current = false;
      secAccRef.current = 0;
      lastTRef.current = 0;
      setFailed(false);
      setBuffering(false);
      setCcOn(false);
      metricsRef.current = createPlaybackMetrics();
      firstFrameSentRef.current = false;
      stallSentRef.current = false;
      reportedErrorRef.current = false;
      videoStartSentRef.current = false;
    } else {
      reportPlayback(false);
      reportForwardBuffer(false);
      metricsRef.current.noteStallEnd();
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

  // Unmount-level safety net: a slide that leaves the rendered window entirely
  // (shouldMount false) unmounts the <video> before the media effect's cleanup
  // can run, so this always releases a live HLS instance on unmount.
  useEffect(() => () => {
    sessionRef.current?.destroy();
    sessionRef.current = null;
  }, []);

  const handleFatal = useCallback(
    (result: HlsFatalResult) => {
      setFailed(true);
      reportPlayback(false);
      if (!reportedErrorRef.current) {
        reportedErrorRef.current = true;
        trackEvent({
          name: "video_error",
          properties: {
            videoId,
            type: result.type,
            ...(result.code !== undefined ? { code: result.code } : {}),
            ...(result.details !== undefined ? { details: result.details } : {}),
          },
        });
      }
    },
    [videoId]
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!source) return;

    const engage = !!video && shouldMount && (active || preheat);
    engagedSrcRef.current = engage ? source : null;

    const teardown = () => {
      sessionRef.current?.destroy();
      sessionRef.current = null;
      attachedSourceRef.current = null;
    };

    if (!engage) {
      // The <video> may already be unmounted (ref null) by the time this runs  - 
      // teardown must still release the HLS instance.
      video?.pause?.();
      video?.removeAttribute?.("src");
      video?.load?.();
      teardown();
      return;
    }

    video.playsInline = true;
    video.preload = "auto";
    // Keep silent while preheating; the sound effect governs playback.
    video.muted = true;

    // Centralized PlaybackManager owns the hls.js instance, retry policy and
    // fatal handling; this component only guards which source is wanted.
    const attach = () => {
      if (attachedSourceRef.current === source || pendingAttachRef.current) return;
      if (isHls) {
        pendingAttachRef.current = true;
        void (async () => {
          try {
            const session = await createHlsSession({
              video,
              src: source,
              config: hlsConfigForNetwork(network),
              onFatal: handleFatal,
            });
            // Cancel only when the slide stopped wanting this source (left the
            // window, or switched slides). A preheat -> active flip keeps
            // engagedSrcRef === source, so the in-flight session still attaches.
            if (engagedSrcRef.current !== source) {
              session?.destroy();
              return;
            }
            if (session) {
              sessionRef.current = session;
              attachedSourceRef.current = source;
            } else {
              // MSE/HLS unsupported: fall back to the native source.
              video.src = source;
              attachedSourceRef.current = source;
            }
          } finally {
            pendingAttachRef.current = false;
          }
        })();
      } else {
        video.src = source;
        attachedSourceRef.current = source;
      }
    };
    attach();

    if (!active) {
      return () => {
        if (engagedSrcRef.current !== source) teardown();
      };
    }

    // Initial load: show the spinner until the first playable frame fires
    // canplay/playing. Failed attaches clear it via onError/fail paths.
    setBuffering(true);

    const tryPlay = async () => {
      if (startedRef.current || pausedByUserRef.current) return;
      startedRef.current = true;
      if (reducedMotionRef.current) return;
      try {
        await video.play();
        if (!videoStartSentRef.current) {
          videoStartSentRef.current = true;
          trackEvent({ name: "video_start", properties: { videoId } });
        }
        if (watchedRef.current !== videoId) {
          watchedRef.current = videoId;
          recordVideoWatched();
        }
      } catch {
        if (!blockedRef.current && soundOnRef.current) {
          blockedRef.current = true;
          video.muted = true;
          try {
            await video.play();
            onAutoplayBlocked();
          } catch {
            // A second rejection, still blocked after muting, is left to the tap-to-play path  -  no user-facing error is warranted.
          }
        }
      }
    };

    if (video.readyState >= 2) {
      tryPlay();
    } else {
      video.addEventListener("loadeddata", tryPlay, { once: true });
      video.addEventListener("canplay", tryPlay, { once: true });
    }

    const updateForwardBuffer = () => {
      let ready = false;
      try {
        const b = video.buffered;
        if (b.length > 0 && Number.isFinite(video.currentTime)) {
          ready = b.end(b.length - 1) - video.currentTime >= FORWARD_BUFFER_TARGET_SECONDS;
        }
      } catch {
        // Some engines throw when buffered is inspected mid-seek; treat as not ready.
      }
      reportForwardBuffer(ready);
    };
    const onTimeUpdate = () => {
      const t = video.currentTime;
      if (video.duration > 0) pctRef.current = t / video.duration;
      const d = t - lastTRef.current;
      // timeupdate fires ~4Hz; delta >6s means stall/seek/loop  -  don't credit it.
      if (!video.paused && d > 0 && d <= 6) secAccRef.current += d;
      lastTRef.current = t; // loop reset: currentTime drops to 0, next delta starts fresh
      updateForwardBuffer();
    };
    const onWaiting = () => {
      setBuffering(true);
      reportPlayback(false);
      reportForwardBuffer(false);
      metricsRef.current.noteStallStart();
    };
    const onStalled = () => {
      setBuffering(true);
      reportPlayback(false);
      reportForwardBuffer(false);
      metricsRef.current.noteStallStart();
    };
    const onPause = () => reportPlayback(false);
    const onPlaying = () => {
      setBuffering(false);
      reportPlayback(true);
      updateForwardBuffer();
      metricsRef.current.noteStallEnd();
      metricsRef.current.noteFirstFrame();
      const firstFrameMs = metricsRef.current.firstFrameMs();
      if (firstFrameMs !== null && !firstFrameSentRef.current) {
        firstFrameSentRef.current = true;
        trackEvent({ name: "video_first_frame", properties: { videoId, ms: firstFrameMs } });
      }
      if (!stallSentRef.current && metricsRef.current.totalStallMs() >= REBUFFER_EVENT_THRESHOLD_MS) {
        stallSentRef.current = true;
        trackEvent({ name: "video_rebuffer", properties: { videoId, ms: metricsRef.current.totalStallMs() } });
      }
    };
    const onCanPlay = () => {
      setBuffering(false);
      metricsRef.current.noteStallEnd();
    };
    const onError = () => {
      setBuffering(false);
      if (sourceIndex < candidates.length - 1) {
        setSourceIndex(sourceIndex + 1);
        return;
      }
      setFailed(true);
      reportPlayback(false);
      if (!reportedErrorRef.current) {
        reportedErrorRef.current = true;
        trackEvent({ name: "video_error", properties: { videoId, type: "media-element" } });
      }
    };
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("stalled", onStalled);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("pause", onPause);
    video.addEventListener("canplay", onCanPlay);
    video.addEventListener("error", onError);

    return () => {
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("stalled", onStalled);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("canplay", onCanPlay);
      video.removeEventListener("error", onError);
      if (attachedSourceRef.current !== source) teardown();
    };
  }, [active, preheat, shouldMount, source, isHls, handleFatal, onAutoplayBlocked, sourceIndex, candidates.length]);

  // blockedRef only guards the one-shot muted replay in tryPlay: an autoplay
  // block flips it, but it must not veto the sound prop, or the speaker toggle
  // stays dead until the slide is scrolled away and back.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !active) return;
    video.muted = !soundOn;
    if (soundOn && video.paused && !pausedByUserRef.current) {
      video.play().catch(() => {});
    }
  }, [soundOn, active]);

  const toggleCC = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      const video = videoRef.current;
      const next = !ccOn;
      setCcOn(next);
      try {
        const tracks = video?.textTracks;
        if (tracks && tracks.length > 0 && tracks[0]) {
          tracks[0].mode = next ? "showing" : "disabled";
        }
      } catch {
        // UI state is already committed by setCcOn above; some browsers throw when the text track is not yet available.
      }
    },
    [ccOn]
  );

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
          crossOrigin="anonymous"
          preload="none"
          poster={poster ?? undefined}
          onClick={togglePlay}
          aria-label={label ?? "Product video"}
        >
          {captionSrc && (
            <track kind="captions" src={captionSrc} srcLang="en" label="English" default />
          )}
        </video>
      ) : poster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img loading="lazy" decoding="async" src={poster} alt="" className="fn-video" aria-hidden />
      ) : (
        <div className="fn-video" style={{ background: "var(--fn-surface-2)" }} aria-hidden />
      )}
      {failed && shouldMount && (
        <div className="fn-video-fallback">
          {poster && (
            // eslint-disable-next-line @next/next/no-img-element
            <img loading="lazy" decoding="async" src={poster} alt="" className="fn-loading-poster" />
          )}
          <span>Video unavailable</span>
        </div>
      )}
      {buffering && !failed && shouldMount && active && (
        <div className="fn-video-fallback" role="status" aria-label="Loading video">
          <span className="fn-spinner" aria-hidden />
        </div>
      )}
      {captionSrc && active && !failed && shouldMount && (
        <button
          type="button"
          onClick={toggleCC}
          aria-pressed={ccOn}
          aria-label={ccOn ? "Hide captions" : "Show captions"}
          title={ccOn ? "Hide captions" : "Show captions"}
          className={ccOn ? "fn-cc fn-cc--on" : "fn-cc"}
        >
          <Captions size={18} strokeWidth={1.75} aria-hidden />
        </button>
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
