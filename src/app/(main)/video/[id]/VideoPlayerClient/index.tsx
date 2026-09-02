"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { videoShareUrl } from "@/lib/share";
import { useOptimisticLike } from "@/hooks/useOptimisticLike";
import { useOptimisticSave } from "@/hooks/useOptimisticSave";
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
  const videoRef = useRef<HTMLVideoElement>(null);

  const hlsUrl = post.videoUrl;
  const isHls = hlsUrl.includes(".m3u8");

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !hlsUrl) return;

    setVideoError(false);
    setVideoReady(false);

    if (isHls && !video.canPlayType("application/vnd.apple.mpegurl")) {
      let hls: import("hls.js").default | null = null;
      (async () => {
        const Hls = (await import("hls.js")).default;
        if (Hls.isSupported()) {
          hls = new Hls({ enableWorker: true, lowLatencyMode: true, backBufferLength: 10 });
          hls.loadSource(hlsUrl);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            setVideoReady(true);
          });
          hls.on(Hls.Events.ERROR, (_e, data) => {
            if (data.fatal) {
              if (data.type === Hls.ErrorTypes.NETWORK_ERROR && (data.response?.code === 403 || data.response?.code === 404)) {
                hls?.destroy();
                setVideoError(true);
                setVideoReady(true);
                return;
              }
              switch (data.type) {
                case Hls.ErrorTypes.NETWORK_ERROR:
                  hls?.startLoad();
                  break;
                case Hls.ErrorTypes.MEDIA_ERROR:
                  hls?.recoverMediaError();
                  break;
                default:
                  hls?.destroy();
                  setVideoError(true);
                  setVideoReady(true);
                  break;
              }
            }
          });
        }
      })();
      return () => {
        hls?.destroy();
      };
    } else {
      video.src = hlsUrl;
      video.load();
    }
  }, [hlsUrl, isHls]);

  const retryVideo = useCallback(() => {
    setVideoError(false);
    setVideoReady(false);
    const video = videoRef.current;
    if (!video) return;
    video.load();
    video.play().catch(() => {});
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
      toast("Failed to copy link");
    }
    fetch(`/api/videos/${encodeURIComponent(post.id)}/share`, { method: "POST" }).catch(() => {});
  };

  const handleVideoProgress = (time: number, duration: number) => {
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
          onToggleCreatorInfo={() => setShowCreatorInfo((prev) => !prev)}
          onVideoError={() => {
            setVideoError(true);
            setVideoReady(true);
          }}
          onVideoReady={() => setVideoReady(true)}
          onVideoProgress={handleVideoProgress}
          onRetry={retryVideo}
        />

        <PlayerOverlay post={post} onBack={() => router.back()} />

        <PlayerContent
          post={post}
          socialProof={socialProof}
          likeCount={likeCount}
          progress={progress}
          showCreatorInfo={showCreatorInfo}
          isLiked={isLiked}
          isSaved={isSaved}
          onCreatorProfile={() => router.push(`/creator/${post.creator.id}`)}
          onProductTag={() => router.push(`/video/${post.id}/product`)}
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
