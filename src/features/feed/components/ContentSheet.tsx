"use client";

import { useState } from "react";
import { ChevronRight, X } from "lucide-react";
import type { VideoPost } from "@/types";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { formatPrice } from "@/utils/format";
import { cn } from "@/utils/cn";

type ContentSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  post: VideoPost;
  onProductTap: () => void;
};

export function ContentSheet({ open, onOpenChange, post, onProductTap }: ContentSheetProps) {
  const [expanded, setExpanded] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (!open) setExpanded(false);
  }

  return (
    <div
      className={cn(
        "fixed inset-0 z-nav transition-opacity duration-state ease-calm",
        open ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
      )}
      aria-hidden={!open}
    >
      <div
        className="absolute inset-0 bg-black/50"
        onClick={() => onOpenChange(false)}
      />

      <div
        className={cn(
          "absolute inset-x-0 bottom-0 flex flex-col rounded-t-rlg border-t border-line bg-surface shadow-sheet",
          "transition-transform will-change-transform"
        )}
        style={{
          height: expanded ? "40dvh" : "22dvh",
          transform: open ? "translateY(0)" : "translateY(100%)",
          transitionDuration: open ? "300ms" : "200ms",
          transitionTimingFunction: open
            ? "cubic-bezier(0.32,0.72,0,1)"
            : "cubic-bezier(0.2,0.8,0.2,1)",
        }}
      >
        <button
          type="button"
          onClick={() => (expanded ? setExpanded(false) : onOpenChange(false))}
          className="mx-auto mt-2.5 mb-1 h-1 w-9 shrink-0 rounded-full bg-surface-2"
          aria-label="Close content"
        />

        <button
          type="button"
          aria-label="Close"
          onClick={() => onOpenChange(false)}
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-ink-3 transition-colors duration-state ease-calm hover:bg-white/8 hover:text-ink"
        >
          <X size={16} strokeWidth={1.75} />
        </button>

        <div className="flex-1 overflow-y-auto no-scrollbar px-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-3 pb-3">
            <Avatar src={post.creator.avatarUrl} alt={post.creator.displayName} size={44} />
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="truncate text-headline text-ink">{post.creator.displayName}</span>
                {post.creator.verified && <VerifiedBadge size={14} />}
              </div>
              <span className="text-caption text-ink-3">
                @{post.creator.id} · <span className="tabular-nums">{post.creator.followers}</span> followers
              </span>
            </div>
          </div>

          <p className={cn(
            "text-body leading-snug text-ink-2",
            expanded ? "" : "line-clamp-2"
          )}>
            {post.caption}
          </p>

          {expanded && (
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onProductTap();
              }}
              className="mt-3 flex w-full items-center gap-2.5 rounded-rmd bg-surface-2 px-3 py-2.5 text-left transition-colors duration-state ease-calm hover:bg-white/8 active:scale-[0.99]"
            >
              <span className="h-9 w-9 shrink-0 overflow-hidden rounded-rsm bg-surface-2">
                <OptimizedImage src={post.product.imageUrl} alt="" />
              </span>
              <div className="min-w-0 flex-1">
                <span className="block truncate text-label text-ink">{post.product.title}</span>
                <span className="text-caption font-bold text-ink tabular-nums">{formatPrice(post.product.price)}</span>
                {post.product.isAffiliate && (
                  <span className="block text-micro text-ink-3">Affiliate link</span>
                )}
              </div>
              <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-ink-2" />
            </button>
          )}

          {!expanded && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="mt-2 text-caption text-ink-3 transition-colors duration-state ease-calm hover:text-ink"
            >
              Tap to expand
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
