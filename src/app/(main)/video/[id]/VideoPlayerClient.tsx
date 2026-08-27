"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Heart, MessageCircle, Share2, Bookmark, ChevronDown } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { formatCount, formatPrice } from "@/utils/format";
import { useToast } from "@/components/ui/Toast";
import { videoShareUrl } from "@/lib/share";
import type { SocialProof } from "./VideoPlayerPageClient";
import "@/features/video/video.css";

interface VideoPlayerClientProps {
  post: import("@/types").VideoPost;
  socialProof?: SocialProof | null;
}

export function VideoPlayerClient({ post, socialProof }: VideoPlayerClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [isLiked, setIsLiked] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [likeCount, setLikeCount] = useState(post.likes);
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
    const next = !isLiked;
    setIsLiked(next);
    setLikeCount((prev) => prev + (next ? 1 : -1));
    toast(next ? "Liked this video" : "Removed like");
  };

  const handleSave = () => {
    const next = !isSaved;
    setIsSaved(next);
    toast(next ? "Video saved" : "Video removed from saves");
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(videoShareUrl(post.id));
      toast("Link copied to clipboard");
    } catch {
      toast("Failed to copy link");
    }
  };

  const handleVideoProgress = (time: number, duration: number) => {
    setProgress((time / duration) * 100);
  };

  return (
    <div className="vp-root">
      <div className="vp-stage">
        {videoError ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.posterUrl || undefined} alt={post.caption} className="vp-poster" />
        ) : (
          <video
            ref={videoRef}
            className="vp-video"
            poster={post.posterUrl || undefined}
            onClick={() => setShowCreatorInfo((prev) => !prev)}
            autoPlay
            loop
            muted={isMuted}
            playsInline
            onError={() => {
              setVideoError(true);
              setVideoReady(true);
            }}
            onCanPlay={() => setVideoReady(true)}
            onTimeUpdate={(e) => {
              const target = e.target as HTMLVideoElement;
              handleVideoProgress(target.currentTime, target.duration);
            }}
            onLoadedMetadata={(e) => {
              const target = e.target as HTMLVideoElement;
              if (!isMuted && target.muted !== isMuted) {
                target.muted = isMuted;
              }
            }}
          />
        )}
        {!videoReady && !videoError && (
          <div className="vp-loading">
            <span className="vp-spinner" aria-hidden />
          </div>
        )}
        {videoError && (
          <button type="button" onClick={retryVideo} className="vp-retry" aria-label="Tap to retry video">
            <span className="vp-retry-pill">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M1 4v6h6" />
                <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
              </svg>
              Tap to retry
            </span>
          </button>
        )}

        <span className="vp-scrim-top" aria-hidden />
        <span className="vp-scrim-bottom" aria-hidden />

        <div className="vp-topbar">
          <button type="button" onClick={() => router.back()} className="vp-iconbtn" aria-label="Back">
            <ChevronDown size={22} strokeWidth={1.75} />
          </button>
          {post.category && <span className="vp-pill">#{post.category}</span>}
        </div>

        <div className="vp-bottom">
          <div className="vp-progress" aria-hidden>
            <div className="vp-progress-fill" style={{ width: `${progress}%` }} />
          </div>

          <div className="vp-content">
            <p className="vp-caption">{post.caption}</p>
            <span className="vp-meta">
              <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatCount(likeCount)} likes</span>
              <span className="vp-meta-dot">•</span>
              <span>{new Date(post.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
            </span>
            {socialProof && socialProof.weeklyViewers > 0 && (
              <p className="vp-socialproof">
                <strong>{formatCount(socialProof.weeklyViewers)}</strong> people watched this week
                {socialProof.weeklyStoreClicks > 0 && (
                  <>
                    {" "}
                    · <strong>{formatCount(socialProof.weeklyStoreClicks)}</strong> checked the price
                  </>
                )}
              </p>
            )}

            <div className={`vp-creator-panel ${showCreatorInfo ? "vp-creator-panel--open" : "vp-creator-panel--collapsed"}`}>
              <div className="vp-creator-row">
                <span className="vp-creator-left">
                  <Avatar src={post.creator.avatarUrl} alt={post.creator.displayName} size={44} />
                  <span>
                    <span className="vp-creator-name">
                      {post.creator.displayName}
                      {post.creator.verified && <VerifiedBadge size={13} />}
                    </span>
                    <span className="vp-creator-handle">@{post.creator.username}</span>
                  </span>
                </span>
                <button type="button" onClick={() => router.push(`/creator/${post.creator.id}`)} className="vp-creator-link">
                  View profile
                </button>
              </div>

              {post.product.id && (
                <div onClick={() => router.push(`/video/${post.id}/product`)} className="vp-product-tag">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={post.product.imageUrl} alt="" className="vp-product-thumb" />
                  <span className="vp-product-meta">
                    <span className="vp-product-title">{post.product.title}</span>
                    <span className="vp-product-price">{formatPrice(post.product.price)}</span>
                  </span>
                  <button type="button" className="vp-product-cta">
                    Shop
                  </button>
                </div>
              )}
            </div>

            <div className="vp-actions">
              <span className="vp-actions-left">
                <button type="button" onClick={handleLike} className={`vp-action ${isLiked ? "vp-action--liked" : ""}`}>
                  <Heart size={28} fill={isLiked ? "currentColor" : "none"} />
                  <span className="vp-action-count">{formatCount(likeCount)}</span>
                </button>

                <button type="button" onClick={() => router.push(`/video/${post.id}/comments`)} className="vp-action">
                  <MessageCircle size={28} />
                  <span className="vp-action-count">{formatCount(post.comments)}</span>
                </button>

                <button type="button" onClick={handleShare} className="vp-action">
                  <Share2 size={28} />
                  <span className="vp-action-count">{formatCount(post.shares)}</span>
                </button>
              </span>

              <button type="button" onClick={handleSave} className="vp-action vp-action--saved" data-saved={isSaved ? "true" : "false"}>
                <Bookmark size={28} fill={isSaved ? "currentColor" : "none"} />
                <span className="vp-action-count">{formatCount(post.saves)}</span>
              </button>
            </div>
          </div>
        </div>

        <button type="button" onClick={toggleMute} className="vp-mute" aria-label={isMuted ? "Unmute" : "Mute"}>
          {isMuted ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
}
