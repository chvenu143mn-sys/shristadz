"use client";

import { useState, useImperativeHandle, forwardRef, useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Heart, MessageCircle, Share2, Bookmark, Music2, ChevronUp, ChevronDown,
  MoreHorizontal, Flag, UserPlus, Check,
} from "lucide-react";
import type { VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { useToast } from "@/components/ui/Toast";
import { Avatar } from "@/components/ui/Avatar";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { VerifiedBadge } from "@/components/ui/Badge";
import { feedVideoShareUrl } from "@/lib/share";
import { useFollow } from "@/hooks/useFollow";
import { useOptimisticLike } from "@/hooks/useOptimisticLike";
import { useOptimisticSave } from "@/hooks/useOptimisticSave";
import { responsiveSrcSet } from "@/lib/image";
import { cn } from "@/utils/cn";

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
    const { following, toggle, isOwn, busy } = useFollow(post.creator.id, { viewerId });
    const { liked, likeCount, toggle: toggleLike } = useOptimisticLike(post.id, post.liked, post.likes);
    const { saved, saveCount, toggle: toggleSave } = useOptimisticSave(post.id, post.saved, post.saves);
    const { toast } = useToast();
    const router = useRouter();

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
        <ProgressBar />

        <button
          type="button"
          aria-label="More options"
          onClick={() => onReport?.(post.id)}
          className="absolute right-3 top-3 z-30 flex h-11 w-11 items-center justify-center rounded-full glass text-ink"
          style={{ top: "calc(12px + env(safe-area-inset-top))" }}
        >
          <MoreHorizontal size={18} strokeWidth={1.75} />
        </button>

        <div className="absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-3 p-4 pb-[calc(76px+env(safe-area-inset-bottom))]">
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <Link
                href={`/creator/${post.creator.id}`}
                className="flex min-w-0 items-center gap-2.5 active:opacity-70"
              >
                <Avatar src={post.creator.avatarUrl} alt={post.creator.displayName} size={38} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-headline leading-tight text-ink">{post.creator.displayName}</span>
                    {post.creator.verified && <VerifiedBadge size={14} />}
                  </div>
                  <span className="text-caption leading-tight text-ink-2">
                    @{post.creator.id} Â· <span className="tabular-nums">{post.creator.followers}</span> followers
                  </span>
                </div>
              </Link>
              {!isOwn && (
                <button
                  type="button"
                  onClick={() => toggle(post.creator.displayName)}
                  aria-pressed={following}
                  disabled={busy}
                  className={cn(
                    "flex h-11 shrink-0 items-center justify-center rounded-full px-4 text-label font-semibold transition-colors duration-state ease-calm",
                    following ? "border border-line text-ink-2" : "bg-white text-black"
                  )}
                >
                  {following ? (
                    <span className="flex items-center gap-1.5"><Check size={16} strokeWidth={2} />Following</span>
                  ) : (
                    <span className="flex items-center gap-1.5"><UserPlus size={16} strokeWidth={2} />Follow</span>
                  )}
                </button>
              )}
            </div>
            <p className="text-body leading-snug text-ink line-clamp-2 max-w-[280px]">{post.caption}</p>
            <ProductTag post={post} onTap={() => onProductTap?.(post.id)} onBrandTap={() => router.push(`/brand/${post.product.brandId}`)} />
            <div className="flex items-center gap-1.5 pt-0.5 text-caption text-ink-2">
              <Music2 size={16} strokeWidth={1.75} />
              <span className="truncate">{post.music}</span>
            </div>
          </div>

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
            onReport={() => onReport?.(post.id)}
          />
        </div>

        <ShareSheet
          open={shareOpen}
          onOpenChange={() => setShareOpen(false)}
          title={`${post.product.title} via Getnayi`}
          url={feedVideoShareUrl(post.id)}
          onReport={() => onReport?.(post.id)}
        />

        <FeedHints onPrev={() => onNavigate(-1)} onNext={() => onNavigate(1)} />
      </article>
    );
  }
);
VideoCard.displayName = "VideoCard";

function ProgressBar() {
  return (
    <div className="absolute inset-x-0 bottom-0 z-30 h-0.5 bg-white/10">
      <div className="h-full bg-white" style={{ width: "34%", transition: "width 8s linear" }} />
    </div>
  );
}

function ActionRail({
  liked, saved, likeCount, commentCount, shareCount, saveCount,
  onLike, onSave, onComments, onShare, onReport,
}: {
  liked: boolean; saved: boolean; likeCount: number; commentCount: number;
  shareCount: number; saveCount: number;
  onLike: () => void; onSave: () => void; onComments: () => void; onShare: () => void; onReport: () => void;
}) {
  return (
    <div className="flex shrink-0 flex-col items-center gap-5 pb-1">
      <RailButton
        label={liked ? "Unlike" : "Like"}
        onClick={onLike}
        active={liked}
        activeColor="text-like"
        icon={<Heart size={28} strokeWidth={1.75} fill={liked ? "currentColor" : "none"} />}
        count={likeCount}
      />
      <RailButton
        label="Comments"
        onClick={onComments}
        icon={<MessageCircle size={28} strokeWidth={1.75} fill="none" />}
        count={commentCount}
      />
      <RailButton
        label="Save"
        onClick={onSave}
        active={saved}
        activeColor="text-ink"
        icon={<Bookmark size={28} strokeWidth={1.75} fill={saved ? "currentColor" : "none"} />}
        count={saveCount}
      />
      <RailButton
        label="Share"
        onClick={onShare}
        icon={<Share2 size={28} strokeWidth={1.75} />}
        count={shareCount}
      />
      <button
        type="button"
        onClick={onReport}
        aria-label="Report video"
        className="flex h-11 w-11 items-center justify-center text-ink-2 transition-colors duration-state ease-calm hover:text-ink active:scale-90"
      >
        <Flag size={20} strokeWidth={1.75} />
      </button>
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

function ProductTag({
  post, onTap, onBrandTap,
}: {
  post: VideoPost; onTap: () => void; onBrandTap: () => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onTap}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onTap(); } }}
      className="flex w-fit cursor-pointer items-center gap-2.5 rounded-rlg glass py-2 pl-2 pr-3 transition-all duration-state ease-calm active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
      aria-label={`View product: ${post.product.title}, â‚¹${post.product.price}`}
    >
      <span className="h-10 w-10 shrink-0 overflow-hidden rounded-rsm bg-surface-2">
        <OptimizedImage src={post.product.imageUrl} alt="" />
      </span>
      <span className="flex min-w-0 flex-col items-start leading-tight">
        <span className="max-w-[160px] truncate text-label font-semibold text-ink">
          {post.product.title}
        </span>
        <span className="text-caption font-bold text-ink">â‚¹{post.product.price}</span>
      </span>
      <span className="ml-1 shrink-0 text-ink-2">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 18l6-6-6-6" />
        </svg>
      </span>
    </div>
  );
}

function FeedHints({ onPrev, onNext }: { onPrev: () => void; onNext: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-y-0 right-2 top-1/2 z-10 hidden -translate-y-1/2 flex-col items-center gap-2 md:flex">
      <button
        type="button"
        onClick={onPrev}
        aria-label="Previous video"
        className="pointer-events-auto flex h-[44px] w-[44px] items-center justify-center rounded-full glass text-ink-2 hover:text-ink"
      >
        <ChevronUp size={20} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        onClick={onNext}
        aria-label="Next video"
        className="pointer-events-auto flex h-[44px] w-[44px] items-center justify-center rounded-full glass text-ink-2 hover:text-ink"
      >
        <ChevronDown size={20} strokeWidth={1.75} />
      </button>
    </div>
  );
}
