"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/lib/ui/Toast";
import { videoShareUrl } from "@/lib/share";
import { useOptimisticLike } from "@/hooks/useOptimisticLike";
import { useOptimisticSave } from "@/hooks/useOptimisticSave";
import { useBack } from "@/hooks/useBack";
import { enqueueEvent } from "@/lib/batch-events";
import { trackFirstWatch } from "@/services/analytics";
import { createHlsConfig } from "@/lib/hls-config";
import type { SocialProof } from "../VideoPlayerPageClient";
import { PlayerSurface } from "./parts/PlayerSurface";
import { PlayerOverlay } from "./parts/PlayerOverlay";
import { PlayerContent } from "./parts/PlayerContent";
import { PlayerControls } from "./parts/PlayerControls";
import type { VideoPost } from "@/types";
import "@/features/video/video.css";

interface VideoPlayerClientProps {
  post: VideoPost;
  socialProof?: SocialProof | null;
}

export function VideoPlayerClient({ post, socialProof }: VideoPlayerClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const goBack = useBack();
  const like = useOptimisticLike(post.id, post.liked, post.likes);
  const isLiked = like.liked;
  const likeCount = like.likeCount;
  const save = useOptimisticSave(post.id, post.saved, post.saves);
  const isSaved = save.saved;
  const [showCreatorInfo, setShowCreatorInfo] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [videoError, setVideoError] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLElement | null>(null);
  const pendingPctRef = useRef(0);
  const paintRef = useRef(0);
  const viewSentRef = useRef(false);
  const secAccRef = useRef(0);
  const lastTRef = useRef(0);
  const lastDurRef = useRef(0);
  const progressRef = useRef(0);
  const hlsRef = useRef<import("hls.js").default | null>(null);
  const netRetryRef = useRef(0);

  const hlsUrl = post.videoUrl;
  const isHls = hlsUrl.includes(".m3u8");

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !hlsUrl) return;

    let mounted = true;
    setVideoError(false);
    setVideoReady(false);
    netRetryRef.current = 0;

    if (isHls && !video.canPlayType("application/vnd.apple.mpegurl")) {
      (async () => {
        const Hls = (await import("hls.js")).default;
        if (!mounted) return;
        if (Hls.isSupported()) {
          const hls = new Hls(createHlsConfig({ lowLatencyMode: true, backBufferLength: 10 }));
          hlsRef.current = hls;
          hls.loadSource(hlsUrl);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            if (mounted) setVideoReady(true);
          });
          hls.on(Hls.Events.ERROR, (_e, data) => {
            if (!mounted || !data.fatal) return;
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR && (data.response?.code === 403 || data.response?.code === 404)) {
              hls.destroy();
              hlsRef.current = null;
              setVideoError(true);
              setVideoReady(true);
              return;
            }
            switch (data.type) {
              case Hls.ErrorTypes.NETWORK_ERROR:
                if (netRetryRef.current < 3) {
                  netRetryRef.current += 1;
                  hls.startLoad();
                } else {
                  hls.destroy();
                  hlsRef.current = null;
                  setVideoError(true);
                  setVideoReady(true);
                }
                break;
              case Hls.ErrorTypes.MEDIA_ERROR:
                hls.recoverMediaError();
                break;
              default:
                hls.destroy();
                hlsRef.current = null;
                setVideoError(true);
                setVideoReady(true);
                break;
            }
          });
        }
      })();
      return () => {
        mounted = false;
        hlsRef.current?.destroy();
        hlsRef.current = null;
      };
    } else {
      video.src = hlsUrl;
      video.load();
      return () => {
        mounted = false;
      };
    }
  }, [hlsUrl, isHls, retryKey]);

  const retryVideo = useCallback(() => {
    hlsRef.current?.destroy();
    hlsRef.current = null;
    netRetryRef.current = 0;
    setVideoError(false);
    setVideoReady(false);
    setRetryKey((k) => k + 1);
  }, []);

  // One view per session per video on the watch page (the feed emits its own).
  useEffect(() => {
    if (viewSentRef.current) return;
    viewSentRef.current = true;
    try {
      const key = `getnayi:wv:${post.id}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Same once-per-session view marker: a storage failure costs one duplicate beacon, never the player.
    }
    enqueueEvent({ type: "view", targetId: post.id, at: Date.now() });
  }, [post.id]);

  // Watch-time heartbeat: credit seconds only while playback actually moves;
  // flush the remainder on pagehide/unmount so closing the tab keeps the time.
  useEffect(() => {
    const send = () => {
      if (secAccRef.current < 1) return;
      const sec = Math.round(secAccRef.current);
      secAccRef.current = 0;
      trackFirstWatch(post.id);
      enqueueEvent({
        type: "progress",
        targetId: post.id,
        meta: { pct: Math.round(progressRef.current), sec, dur: lastDurRef.current || undefined },
        at: Date.now(),
      });
    };
    const id = setInterval(() => {
      if (secAccRef.current >= 2) send();
    }, 10_000);
    window.addEventListener("pagehide", send);
    return () => {
      window.removeEventListener("pagehide", send);
      clearInterval(id);
      send();
    };
  }, [post.id]);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    const next = !isMuted;
    setIsMuted(next);
    if (video) {
      video.muted = next;
      if (!next && video.paused) {
        video.play().catch(() => {});
      }
    }
  }, [isMuted]);

  const handleLike = () => {
    like.toggle();
  };

  const handleSave = () => {
    save.toggle();
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(videoShareUrl(post.id));
      toast("Link copied to clipboard");
    } catch {
      toast("Failed to copy link", "error");
    }
    fetch(`/api/videos/${encodeURIComponent(post.id)}/share`, { method: "POST" }).catch(() => {});
  };

  const paintProgress = useCallback(() => {
    paintRef.current = 0;
    const fill =
      fillRef.current && fillRef.current.isConnected
        ? fillRef.current
        : rootRef.current?.querySelector<HTMLElement>(".vp-progress-fill");
    if (!fill) return;
    fillRef.current = fill;
    fill.style.transform = `scaleX(${pendingPctRef.current / 100})`;
  }, []);

  useEffect(() => {
    return () => {
      if (paintRef.current) {
        cancelAnimationFrame(paintRef.current);
        paintRef.current = 0;
      }
    };
  }, []);

  const handleVideoProgress = (time: number, duration: number) => {
    if (!Number.isFinite(time) || !Number.isFinite(duration) || !duration) {
      pendingPctRef.current = 0;
      if (!paintRef.current) paintRef.current = requestAnimationFrame(paintProgress);
      return;
    }
    pendingPctRef.current = (time / duration) * 100;
    progressRef.current = pendingPctRef.current;
    if (!paintRef.current) paintRef.current = requestAnimationFrame(paintProgress);
    const d = time - lastTRef.current;
    // >6s jump = seek/stall  -  don't credit it as watched time.
    if (d > 0 && d <= 6) secAccRef.current += d;
    lastTRef.current = time;
    lastDurRef.current = duration;
  };

  return (
    <div className="vp-root" role="main" ref={rootRef}>
      <h1 className="sr-only">{post.caption || "Getnayi video"}</h1>
      <div className="vp-stage">
        <PlayerSurface
          post={post}
          videoRef={videoRef}
          isMuted={isMuted}
          videoError={videoError}
          videoReady={videoReady}
          captionSrc={post.captionTrackUrl ?? null}
          onToggleCreatorInfo={() => setShowCreatorInfo((prev) => !prev)}
          onVideoError={() => {
            setVideoError(true);
            setVideoReady(true);
          }}
          onVideoReady={() => setVideoReady(true)}
          onVideoProgress={handleVideoProgress}
          onRetry={retryVideo}
        />

        <PlayerOverlay post={post} onBack={goBack} />

        <PlayerContent
          post={post}
          socialProof={socialProof}
          likeCount={likeCount}
          progress={0}
          showCreatorInfo={showCreatorInfo}
          isLiked={isLiked}
          isSaved={isSaved}
          onCreatorProfile={() => router.push(`/creator/${post.creator.id}`)}
          onProductTag={
            post.product.id ? () => router.push(`/product/${post.product.id}`) : undefined
          }
          onLike={handleLike}
          onComments={() => router.push(`/video/${post.id}/comments`)}
          onShare={handleShare}
          onSave={handleSave}
        />

        <PlayerControls isMuted={isMuted} onToggleMute={toggleMute} />
      </div>
    </div>
  );
}
