"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { videoShareUrl } from "@/lib/share";
import { useOptimisticLike } from "@/hooks/useOptimisticLike";
import { useOptimisticSave } from "@/hooks/useOptimisticSave";
import { useBack } from "@/hooks/useBack";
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
  const [progress, setProgress] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [videoError, setVideoError] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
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
          const hls = new Hls({ enableWorker: true, lowLatencyMode: true, backBufferLength: 10 });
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

  const handleVideoProgress = (time: number, duration: number) => {
    if (!Number.isFinite(time) || !Number.isFinite(duration) || !duration) {
      setProgress(0);
      return;
    }
    setProgress((time / duration) * 100);
  };

  return (
    <div className="vp-root">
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
          progress={progress}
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
