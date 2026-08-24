"use client";

import { useState, useImperativeHandle, forwardRef, useEffect, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import {
  Heart, MessageCircle, Share2, Bookmark, ChevronDown, ChevronRight, Volume2, VolumeX,
} from "lucide-react";
import type { VideoPost } from "@/types";
import { formatCount, formatPrice } from "@/utils/format";
import { Avatar } from "@/components/ui/Avatar";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { VerifiedBadge } from "@/components/ui/Badge";
import { feedVideoShareUrl } from "@/lib/share";
import { useOptimisticLike } from "@/hooks/useOptimisticLike";
import { useOptimisticSave } from "@/hooks/useOptimisticSave";
import { responsiveSrcSet } from "@/lib/image";
import { cn } from "@/utils/cn";
import { ContentSheet } from "./ContentSheet";

const ShareSheet = dynamic(() => import("@/components/ShareSheet").then((m) => m.ShareSheet), { ssr: false });

type VideoCardProps = {
  post: VideoPost;
  viewerId?: string | null;
  active?: boolean;
  preload?: boolean;
  onNavigate: (dir: number) => void;
  onProductTap?: (videoId: string) => void;
  onCommentsTap?: (videoId: string) => void;
  onReport?: (videoId: string) => void;
};

export type VideoCardHandle = {
  play: () => void;
  pause: () => void;
};

export const VideoCard = forwardRef<VideoCardHandle, VideoCardProps>(
  ({ post, viewerId, active, preload, onNavigate, onProductTap, onCommentsTap, onReport }, ref) => {
    const [shareOpen, setShareOpen] = useState(false);
    const [contentSheetOpen, setContentSheetOpen] = useState(false);
    const [muted, setMuted] = useState(true);
    const [ready, setReady] = useState(false);
    const [videoError, setVideoError] = useState(false);
    const [prevActive, setPrevActive] = useState(active);
    if (prevActive !== active) {
      setPrevActive(active);
      if (active) setVideoError(false);
    }
    const videoRef = useRef<HTMLVideoElement>(null);
    const hlsRef = useRef<import("hls.js").default | null>(null);
    const { liked, likeCount, toggle: toggleLike } = useOptimisticLike(post.id, post.liked, post.likes);
    const { saved, saveCount, toggle: toggleSave } = useOptimisticSave(post.id, post.saved, post.saves);

    const hlsUrl = post.videoUrl;
    const isHls = hlsUrl.includes(".m3u8");

    const attachHls = useCallback(async (video: HTMLVideoElement, url: string) => {
      const canPlayNative = video.canPlayType("application/vnd.apple.mpegurl");
      if (canPlayNative) {
        video.src = url;
        return;
      }
      const Hls = (await import("hls.js")).default;
      if (Hls.isSupported()) {
        if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null; }
        const hls = new Hls({ enableWorker: true, lowLatencyMode: true, backBufferLength: 10 });
        hlsRef.current = hls;
        hls.loadSource(url);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => { setReady(true); });
        hls.on(Hls.Events.ERROR, (_e, data) => {
          if (data.fatal) {
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR && (data.response?.code === 403 || data.response?.code === 404)) {
              hls.destroy();
              hlsRef.current = null;
              setVideoError(true);
              setReady(true);
              return;
            }
            switch (data.type) {
              case Hls.ErrorTypes.NETWORK_ERROR: hls.startLoad(); break;
              case Hls.ErrorTypes.MEDIA_ERROR: hls.recoverMediaError(); break;
              default: hls.destroy(); setVideoError(true); setReady(true); break;
            }
          }
        });
      }
    }, []);

    useEffect(() => {
      const video = videoRef.current;
      if (!video) return;

      if (active && hlsUrl) {
        if (isHls) {
          attachHls(video, hlsUrl);
        } else {
          video.src = hlsUrl;
        }
        video.preload = "auto";
        const tryPlay = () => {
          video.muted = true;
          video.playsInline = true;
          video.play().catch(() => {});
        };
        if (video.readyState >= 2) tryPlay();
        else video.addEventListener("loadeddata", tryPlay, { once: true });
      } else if (preload && hlsUrl) {
        video.preload = "metadata";
        if (isHls) {
          attachHls(video, hlsUrl);
        } else {
          video.src = hlsUrl;
        }
      } else {
        video.removeAttribute("src");
        video.preload = "none";
        if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null; }
        queueMicrotask(() => setReady(false));
      }

      return () => {
        if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null; }
      };
    }, [active, preload, hlsUrl, isHls, attachHls]);

    useEffect(() => {
      const video = videoRef.current;
      if (!video) return;
      video.muted = muted;
    }, [muted]);

    const togglePlay = useCallback(() => {
      const video = videoRef.current;
      if (!video) return;
      if (video.paused) video.play().catch(() => {});
      else video.pause();
    }, []);

    const toggleMute = useCallback(() => {
      setMuted((m) => {
        const next = !m;
        const video = videoRef.current;
        if (video) {
          video.muted = next;
          if (!next && video.paused) video.play().catch(() => {});
        }
        return next;
      });
    }, []);

    const retryVideo = useCallback(() => {
      setVideoError(false);
      setReady(false);
      const video = videoRef.current;
      if (!video || !hlsUrl) return;
      if (isHls) {
        attachHls(video, hlsUrl);
      } else {
        video.src = hlsUrl;
        video.load();
      }
      video.muted = muted;
      video.playsInline = true;
      video.play().catch(() => {});
    }, [hlsUrl, isHls, attachHls, muted]);

    useImperativeHandle(ref, () => ({
      play: () => { const v = videoRef.current; if (v) { v.muted = muted; v.play().catch(() => {}); } },
      pause: () => { const v = videoRef.current; if (v) v.pause(); },
    }), [muted]);

    return (
      <article className="relative h-full w-full overflow-hidden bg-bg">
        {post.posterUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={post.posterUrl}
            alt=""
            aria-hidden
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : null}
        <video
          ref={videoRef}
          className="absolute inset-0 h-full w-full object-cover"
          muted={muted}
          playsInline
          loop
          autoPlay={active}
          preload={active ? "auto" : preload ? "metadata" : "none"}
          onClick={togglePlay}
          onCanPlay={() => setReady(true)}
          onError={() => { setVideoError(true); setReady(true); }}
          aria-label={post.caption}
        />
        {!ready && active && !videoError && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-black/30 backdrop-blur-sm">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            </div>
          </div>
        )}
        {videoError && active && (
          <button
            type="button"
            onClick={retryVideo}
            className="absolute inset-0 z-overlay flex flex-col items-center justify-center"
            aria-label="Tap to retry video"
          >
            <div className="flex items-center gap-2 rounded-full bg-white/12 px-5 py-2.5 backdrop-blur-xl">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-white">
                <path d="M1 4v6h6" />
                <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
              </svg>
              <span className="text-label font-semibold text-white">Tap to retry</span>
            </div>
          </button>
        )}

        <button
          type="button"
          onClick={toggleMute}
          className="absolute right-3 top-3 z-chrome flex h-9 w-9 items-center justify-center rounded-full bg-black/30 backdrop-blur-sm transition-colors"
          aria-label={muted ? "Unmute" : "Mute"}
        >
          {muted ? <VolumeX size={18} strokeWidth={1.75} className="text-white" /> : <Volume2 size={18} strokeWidth={1.75} className="text-white" />}
        </button>

        <div className="scrim pointer-events-none absolute inset-0" />
        <div className="scrim-top pointer-events-none absolute inset-0" />

        <ActionRail
          liked={liked}
          saved={saved}
          likeCount={likeCount}
          commentCount={post.comments}
          shareCount={post.shares}
          saveCount={saveCount}
          onLike={() => { toggleLike(); }}
          onSave={() => { toggleSave(); }}
          onComments={() => onCommentsTap?.(post.id)}
          onShare={() => setShareOpen(true)}
        />

        <div
          className="absolute bottom-0 left-0 z-chrome p-4 pb-[calc(80px+env(safe-area-inset-bottom))]"
          style={{ paddingRight: "4rem" }}
        >
          <button
            type="button"
            onClick={() => setContentSheetOpen(true)}
            className="block w-full text-left"
            aria-label="Open content details"
          >
            <div className="flex items-center gap-2.5">
              <Avatar src={post.creator.avatarUrl} alt={post.creator.displayName} size={36} />
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="truncate text-headline leading-tight text-ink">{post.creator.displayName}</span>
                  {post.creator.verified && <VerifiedBadge size={14} />}
                </div>
              </div>
            </div>
            <p className="mt-1 max-w-[280px] text-body leading-snug text-ink line-clamp-2">
              {post.caption}
              <ChevronDown size={14} strokeWidth={1.75} className="ml-1 inline text-ink-3" />
            </p>
          </button>

          <button
            type="button"
            onClick={() => onProductTap?.(post.id)}
            className="mt-2 flex w-full items-center gap-2.5 py-1 text-left"
            aria-label={`View product: ${post.product.title}`}
          >
            <span className="h-9 w-9 shrink-0 overflow-hidden rounded-rsm bg-surface-2">
              <OptimizedImage src={post.product.imageUrl} alt="" />
            </span>
            <span className="min-w-0 flex-1 truncate text-label text-ink">{post.product.title}</span>
            <span className="shrink-0 text-caption font-bold text-ink tabular-nums">{formatPrice(post.product.price)}</span>
            <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-ink-2" />
          </button>
        </div>

        <ContentSheet
          open={contentSheetOpen}
          onOpenChange={setContentSheetOpen}
          post={post}
          onProductTap={() => onProductTap?.(post.id)}
        />

        <span className="pointer-events-none absolute bottom-3 right-14 z-chrome rounded-full bg-black/55 px-2 py-0.5 text-micro font-medium text-ink backdrop-blur-sm">
          getnayi.com \u00B7 @{post.creator.username}
        </span>

        <ShareSheet
          open={shareOpen}
          onOpenChange={() => setShareOpen(false)}
          title={`${post.product.title} via Getnayi`}
          url={feedVideoShareUrl(post.id)}
          context={`Dekho iska real video before you buy \uD83D\uDC40\n${post.product.title} — ${formatPrice(post.product.price)}`}
          creatorHandle={post.creator.username}
          videoId={post.id}
          playbackUrl={post.videoUrl}
          onReport={() => onReport?.(post.id)}
        />
      </article>
    );
  }
);
VideoCard.displayName = "VideoCard";

function ActionRail({
  liked, saved, likeCount, commentCount, shareCount, saveCount,
  onLike, onSave, onComments, onShare,
}: {
  liked: boolean; saved: boolean; likeCount: number; commentCount: number;
  shareCount: number; saveCount: number;
  onLike: () => void; onSave: () => void; onComments: () => void; onShare: () => void;
}) {
  return (
    <div
      className="absolute right-3 z-chrome flex flex-col items-center gap-6"
      style={{ bottom: "calc(140px + env(safe-area-inset-bottom))" }}
    >
      <RailButton
        label={liked ? "Unlike" : "Like"}
        onClick={onLike}
        active={liked}
        activeColor="text-like"
        icon={<Heart size={26} strokeWidth={1.75} fill={liked ? "currentColor" : "none"} />}
        count={likeCount}
      />
      <RailButton
        label="Comments"
        onClick={onComments}
        icon={<MessageCircle size={26} strokeWidth={1.75} fill="none" />}
        count={commentCount}
      />
      <RailButton
        label="Save"
        onClick={onSave}
        active={saved}
        activeColor="text-ink"
        icon={<Bookmark size={26} strokeWidth={1.75} fill={saved ? "currentColor" : "none"} />}
        count={saveCount}
      />
      <RailButton
        label="Share"
        onClick={onShare}
        icon={<Share2 size={26} strokeWidth={1.75} />}
        count={shareCount}
      />
    </div>
  );
}

function RailButton({
  label, icon, count, active, activeColor, onClick,
}: {
  label: string; icon: React.ReactNode; count: number; active?: boolean; activeColor?: string; onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label}: ${formatCount(count)}`}
      aria-pressed={active}
      className="group flex flex-col items-center gap-1.5 transition-transform duration-micro ease-calm active:scale-90"
    >
      <span
        className={cn(
          "flex h-11 w-11 items-center justify-center transition-colors duration-state ease-calm",
          active ? (activeColor ?? "text-ink") : "text-ink group-hover:text-white"
        )}
        style={{ filter: "drop-shadow(0 1px 3px rgba(0,0,0,0.5))" }}
      >
        {icon}
      </span>
      <span className="text-micro tabular-nums text-ink font-semibold" style={{ textShadow: "0 1px 3px rgba(0,0,0,0.7)" }}>{formatCount(count)}</span>
    </button>
  );
}
