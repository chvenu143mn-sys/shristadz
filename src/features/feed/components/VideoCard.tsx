"use client";

import { useState, useImperativeHandle, forwardRef, useEffect } from "react";
import dynamic from "next/dynamic";
import {
  Heart, MessageCircle, Share2, Bookmark, ChevronDown, ChevronRight,
} from "lucide-react";
import type { VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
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

export const VideoCard = forwardRef<{ play: () => void; pause: () => void }, VideoCardProps>(
  ({ post, viewerId, active, preload, onNavigate, onProductTap, onCommentsTap, onReport }, ref) => {
    const [shareOpen, setShareOpen] = useState(false);
    const [contentSheetOpen, setContentSheetOpen] = useState(false);
    const { liked, likeCount, toggle: toggleLike } = useOptimisticLike(post.id, post.liked, post.likes);
    const { saved, saveCount, toggle: toggleSave } = useOptimisticSave(post.id, post.saved, post.saves);

    useImperativeHandle(ref, () => ({ play: () => {}, pause: () => {} }));
    useEffect(() => () => {}, []);

    return (
      <article className="relative h-full w-full overflow-hidden bg-bg">
        <div className="absolute inset-0">
          <OptimizedImage
            src={post.posterUrl}
            alt=""
            priority
            sizes="(max-width: 640px) 100vw, 50vw"
            srcSet={responsiveSrcSet(post.posterUrl, { widths: [480, 960, 1440], fit: "cover" }) || undefined}
            className="h-full w-full object-cover"
          />
        </div>
        {active && post.embedUrl && (
          <iframe
            src={`${post.embedUrl}&autoplay=true&muted=true&loop=true&controls=false`}
            title={post.caption}
            className="absolute inset-0 h-full w-full border-0"
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
            loading="eager"
          />
        )}
        {preload && !active && post.embedUrl && (
          <iframe
            src={`${post.embedUrl}&autoplay=false&muted=true&loop=true&controls=false`}
            title={`Preload ${post.caption}`}
            className="pointer-events-none absolute inset-0 h-full w-full border-0 opacity-0"
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
            loading="eager"
            tabIndex={-1}
            aria-hidden
          />
        )}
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
          className="absolute bottom-0 left-0 z-20 p-4 pb-[calc(80px+env(safe-area-inset-bottom))]"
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
            <span className="shrink-0 text-caption font-bold text-ink tabular-nums">₹{post.product.price}</span>
            <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-ink-2" />
          </button>
        </div>

        <ContentSheet
          open={contentSheetOpen}
          onOpenChange={setContentSheetOpen}
          post={post}
          onProductTap={() => onProductTap?.(post.id)}
        />

        <ShareSheet
          open={shareOpen}
          onOpenChange={() => setShareOpen(false)}
          title={`${post.product.title} via Getnayi`}
          url={feedVideoShareUrl(post.id)}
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
      className="absolute right-3 z-20 flex flex-col items-center gap-6"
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
