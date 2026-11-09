"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Captions, Pause, Play } from "lucide-react";
import { sendFeedEvents } from "../interactions";
import { recordVideoWatched } from "@/lib/pwa/engagement";
import { trackFirstWatch, trackEvent } from "@/services/analytics";
import { createHlsConfig } from "@/lib/hls-config";
import { createPlaybackMetrics, REBUFFER_EVENT_THRESHOLD_MS } from "../playback/PlaybackMetrics";
import { reportPlayback } from "../preload/playback-state";

function currentDur(v: HTMLVideoElement | null): number | undefined {
  return v && Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration) : undefined;
}

type VideoSurfaceProps = {
  videoId: string;
  src: string | null;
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

export function VideoSurface({ videoId, src, poster, captionSrc, label, active, shouldMount, preheat, soundOn, onAutoplayBlocked }: VideoSurfaceProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<import("hls.js").default | null>(null);
  const attachedSourceRef = useRef<string | null>(null);
  const attachingRef = useRef(false);
  // Playback metrics are anchored at the engagement (active flip), not at
  // mount: firstFrameMs measures from when the slide became the active one,
  // so preheat lead time is not counted as cold-start latency.
  const metricsRef = useRef(createPlaybackMetrics());
  const firstFrameSentRef = useRef(false);
  const stallSentRef = useRef(false);
  const reportedErrorRef = useRef(false);
  const engagedSrcRef = useRef<string | null>(null);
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
  // Buffering: true from attach until the first playable frame, and during
  // any mid-playback stall. Previously a stall showed a frozen frame with no
  // affordance  -  the spinner is the only new UI.
  const [buffering, setBuffering] = useState(false);
  // Captions ship on by default when a track exists (WCAG 1.2.2), so the toggle
  // starts in the same state the browser puts the track in.
  const [ccOn, setCcOn] = useState(() => Boolean(captionSrc));

  const isHls = src?.includes(".m3u8") ?? false;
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
    } else {
      reportPlayback(false);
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
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
  }, []);

  const attachHls = useCallback(
    (video: HTMLVideoElement, url: string, HlsCtor: typeof import("hls.js").default) => {
      if (!HlsCtor.isSupported()) {
        setFailed(true);
        return;
      }
      netRetryRef.current = 0;
      mediaRetryRef.current = 0;
      const hls = new HlsCtor(createHlsConfig());
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(HlsCtor.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        const fail = () => {
          hls.destroy();
          hlsRef.current = null;
          setFailed(true);
          reportPlayback(false);
          if (!reportedErrorRef.current) {
            reportedErrorRef.current = true;
            trackEvent({
              name: "video_error",
              properties: {
                videoId,
                type: data.type,
                ...(data.response?.code !== undefined ? { code: data.response.code } : {}),
                ...(data.details !== undefined ? { details: data.details } : {}),
              },
            });
          }
        };
        switch (data.type) {
          case HlsCtor.ErrorTypes.NETWORK_ERROR:
            if (netRetryRef.current < 3) {
              netRetryRef.current += 1;
              hls.startLoad();
            } else {
              fail();
            }
            break;
          case HlsCtor.ErrorTypes.MEDIA_ERROR:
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
    if (!src) return;

    const engage = !!video && shouldMount && (active || preheat);
    engagedSrcRef.current = engage ? src : null;

    const teardown = () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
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

    // hls.js is 569KB decoded / 179KB on the wire and only needed when an HLS
    // stream actually attaches  -  load it on demand so non-video first views
    // (settings-class pages prefetch the feed) never download the player.
    const attach = () => {
      if (attachedSourceRef.current === src || attachingRef.current) return;
      if (isHls) {
        attachingRef.current = true;
        void (async () => {
          try {
            const HlsCtor = (await import("hls.js")).default;
            // Cancel only when the slide stopped wanting this source (left the
            // window, or switched slides). A preheat -> active flip keeps
            // engagedSrcRef === src, so the in-flight import still attaches.
            if (engagedSrcRef.current !== src) return;
            if (HlsCtor.isSupported()) {
              attachHls(video, src, HlsCtor);
            } else {
              video.src = src;
            }
            attachedSourceRef.current = src;
          } finally {
            attachingRef.current = false;
          }
        })();
      } else {
        video.src = src;
        attachedSourceRef.current = src;
      }
    };
    attach();

    if (!active) {
      return () => {
        if (engagedSrcRef.current !== src) teardown();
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

    const onTimeUpdate = () => {
      const t = video.currentTime;
      if (video.duration > 0) pctRef.current = t / video.duration;
      const d = t - lastTRef.current;
      // timeupdate fires ~4Hz; delta >6s means stall/seek/loop  -  don't credit it.
      if (!video.paused && d > 0 && d <= 6) secAccRef.current += d;
      lastTRef.current = t; // loop reset: currentTime drops to 0, next delta starts fresh
    };
    const onWaiting = () => {
      setBuffering(true);
      reportPlayback(false);
      metricsRef.current.noteStallStart();
    };
    const onStalled = () => {
      setBuffering(true);
      reportPlayback(false);
      metricsRef.current.noteStallStart();
    };
    const onPause = () => reportPlayback(false);
    const onPlaying = () => {
      setBuffering(false);
      reportPlayback(true);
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
      if (attachedSourceRef.current !== src) teardown();
    };
  }, [active, preheat, shouldMount, src, isHls, attachHls, onAutoplayBlocked]);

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
