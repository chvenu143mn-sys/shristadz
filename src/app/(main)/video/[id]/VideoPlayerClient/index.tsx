"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Flag, Share2 } from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import { videoShareUrl } from "@/lib/share";
import { useOptimisticToggle } from "@/hooks/useOptimisticToggle";
import { useBack } from "@/hooks/useBack";
import { useFollow } from "@/hooks/useFollow";
import { useComments } from "@/hooks/useComments";
import { enqueueEvent } from "@/lib/batch-events";
import { trackFirstWatch } from "@/services/analytics";
import { createHlsSession, type HlsSession } from "@/features/feednext/playback/PlaybackManager";
import { ReportSheet } from "@/components/ReportSheet";
import type { SocialProof } from "../VideoPlayerPageClient";
import { PlayerSurface } from "./parts/PlayerSurface";
import { PlayerOverlay } from "./parts/PlayerOverlay";
import { PlayerContent } from "./parts/PlayerContent";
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
  const like = useOptimisticToggle(
    post.id,
    "like",
    { add: "add", remove: "remove", label: "Failed to update like" },
    { on: post.liked, count: post.likes }
  );
  const isLiked = like.on;
  const likeCount = like.count;
  const save = useOptimisticToggle(
    post.id,
    "save",
    { add: "add", remove: "remove", label: "Failed to update save" },
    { on: post.saved, count: post.saves }
  );
  const isSaved = save.on;
  const follow = useFollow(post.creator.id);
  const { comments } = useComments(post.id);
  const [isMuted, setIsMuted] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [now, setNow] = useState(0);
  const [duration, setDuration] = useState(0);
  const [videoError, setVideoError] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const viewSentRef = useRef(false);
  const secAccRef = useRef(0);
  const lastTRef = useRef(0);
  const lastDurRef = useRef(0);
  const progressRef = useRef(0);
  const sessionRef = useRef<HlsSession | null>(null);

  const hlsUrl = post.videoUrl;
  const isHls = hlsUrl.includes(".m3u8");

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !hlsUrl) return;

    let mounted = true;
    setVideoError(false);
    setVideoReady(false);

    if (isHls && !video.canPlayType("application/vnd.apple.mpegurl")) {
      void (async () => {
        const session = await createHlsSession({
          video,
          src: hlsUrl,
          config: { lowLatencyMode: true, backBufferLength: 10 },
          failFastCodes: [403, 404],
          onManifestParsed: () => {
            if (mounted) setVideoReady(true);
          },
          onFatal: () => {
            if (!mounted) return;
            setVideoError(true);
            setVideoReady(true);
          },
        });
        if (!mounted) {
          session?.destroy();
          return;
        }
        if (session) sessionRef.current = session;
      })();
      return () => {
        mounted = false;
        sessionRef.current?.destroy();
        sessionRef.current = null;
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
    sessionRef.current?.destroy();
    sessionRef.current = null;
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

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, []);

  const handleSeek = useCallback((value: number) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(value)) return;
    video.currentTime = value;
    setNow(value);
  }, []);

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

  const handleVideoProgress = (time: number, dur: number) => {
    setNow(time);
    setDuration(Number.isFinite(dur) ? dur : 0);
    if (!Number.isFinite(time) || !Number.isFinite(dur) || !dur) {
      progressRef.current = 0;
      return;
    }
    progressRef.current = (time / dur) * 100;
    const delta = time - lastTRef.current;
    // >6s jump = seek/stall - don't credit it as watched time.
    if (delta > 0 && delta <= 6) secAccRef.current += delta;
    lastTRef.current = time;
    lastDurRef.current = dur;
  };

  const commentTotal = post.comments;
  const preview = (comments ?? []).slice(0, 2);

  return (
    <div className="vp-root" role="main">
      <h1 className="vp-sr">{post.caption || "Getnayi video"}</h1>

      <header className="vp-topbar">
        <div className="vp-topbar-left">
          <button type="button" onClick={goBack} className="vp-backbtn" aria-label="Back">
            <ArrowLeft aria-hidden />
          </button>
          <span className="vp-topbar-title">{post.creator.displayName}</span>
        </div>
        <div className="vp-topbar-right">
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="vp-iconbtn"
            aria-label="Report video"
          >
            <Flag size={20} strokeWidth={1.75} aria-hidden />
          </button>
          <button type="button" onClick={handleShare} className="vp-iconbtn" aria-label="Share video">
            <Share2 size={20} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
      </header>

      <div className="vp-stage">
        <PlayerSurface
          post={post}
          videoRef={videoRef}
          isMuted={isMuted}
          videoError={videoError}
          videoReady={videoReady}
          captionSrc={post.captionTrackUrl ?? null}
          onVideoError={() => {
            setVideoError(true);
            setVideoReady(true);
          }}
          onVideoReady={() => setVideoReady(true)}
          onVideoProgress={handleVideoProgress}
          onPlayingChange={setIsPlaying}
          onRetry={retryVideo}
        />

        <PlayerOverlay
          isPlaying={isPlaying}
          isMuted={isMuted}
          now={now}
          duration={duration}
          onTogglePlay={togglePlay}
          onToggleMute={toggleMute}
          onSeek={handleSeek}
        />
      </div>

      <PlayerContent
        post={post}
        socialProof={socialProof}
        likeCount={likeCount}
        isLiked={isLiked}
        isSaved={isSaved}
        following={follow.following}
        followBusy={follow.busy}
        isOwnCreator={follow.isOwn}
        onFollow={() => follow.toggle(post.creator.displayName)}
        onLike={handleLike}
        onSave={handleSave}
        onProduct={
          post.product.id ? () => router.push(`/product/${post.product.id}`) : undefined
        }
        commentsHref={`/video/${post.id}/comments`}
        commentTotal={commentTotal}
        preview={preview}
      />

      <ReportSheet
        open={reportOpen}
        onOpenChange={() => setReportOpen(false)}
        target={{ id: post.id, type: "video", title: post.caption.slice(0, 50) }}
      />
    </div>
  );
}
