"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Package, Flag, Eye, Heart, MessageCircle, ArrowUpRight } from "lucide-react";
import type { ProductDetail } from "@/features/products/productDetail";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { useFollow } from "@/hooks/useFollow";
import { formatCount } from "@/utils/format";
import { cn } from "@/utils/cn";

const ReportSheet = dynamic(() => import("@/features/feed/components/ReportSheet").then((m) => m.ReportSheet), { ssr: false });

function formatDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.floor(totalSeconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function ProductDetailClient({ detail }: { detail: ProductDetail }) {
  const { product, video, creator, siblings } = detail;
  const { following, toggle, isOwn, busy } = useFollow(creator?.id);
  const [reportOpen, setReportOpen] = useState(false);

  const imageSrc = product.imageUrl ?? video?.thumbnailUrl ?? null;

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <div className="aspect-square w-full bg-surface-2">
        {imageSrc ? (
          <OptimizedImage src={imageSrc} alt={product.title} aspectRatio="1/1" priority />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-ink-3">
            <Package size={40} strokeWidth={1.5} aria-hidden />
          </div>
        )}
      </div>

      <div className="px-4 pt-4">
        <h1 className="text-headline text-ink">{product.title}</h1>
        {product.price && (
          <p className="mt-1 text-title font-bold tabular-nums text-ink">₹{product.price}</p>
        )}
      </div>

      {product.isAffiliate && (
        <p className="px-4 pt-1.5 text-caption text-ink-3">
          Affiliate link — the creator may earn a commission
        </p>
      )}

      {product.description && (
        <p className="px-4 pt-3 text-body leading-relaxed text-ink-2">{product.description}</p>
      )}

      {product.url && !product.store && (
        <p className="mx-4 mt-4 text-caption text-ink-3">
          The product link for this item is no longer available.
        </p>
      )}

      {product.url && product.store && (
        <div className="mx-4 mt-4">
          <a
            href={product.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-12 items-center justify-center gap-2 rounded-rmd bg-accent text-label font-semibold text-accent-ink transition-all duration-state ease-calm hover:bg-accent-hover active:scale-[0.98]"
          >
            {product.store.ctaLabel}
            <ArrowUpRight size={16} strokeWidth={1.75} />
          </a>
          <p className="mt-2 text-center text-caption text-ink-3">
            You&rsquo;ll complete your order on <span className="text-ink-2">{product.store.domain}</span>
            {!product.store.approved && (
              <span className="ml-1.5 inline-flex items-center rounded-full border border-line px-2 py-0.5 text-micro font-medium">
                New seller — not yet reviewed
              </span>
            )}
          </p>
        </div>
      )}

      {video && (
        <Link href={`/video/${video.id}`} className="mt-5 block px-4">
          <div className="overflow-hidden rounded-rmd border border-line bg-surface">
            {video.thumbnailUrl && (
              <OptimizedImage src={video.thumbnailUrl} alt="" aspectRatio="16/9" />
            )}
            <div className="p-3">
              <p className="truncate text-label font-semibold text-ink">{video.title}</p>
              <div className="mt-1.5 flex items-center gap-3 text-micro tabular-nums text-ink-3">
                {video.duration != null && <span>{formatDuration(video.duration)}</span>}
                <span className="flex items-center gap-1">
                  <Eye size={12} strokeWidth={1.75} />
                  {formatCount(video.viewCount)}
                </span>
                <span className="flex items-center gap-1">
                  <Heart size={12} strokeWidth={1.75} />
                  {formatCount(video.likeCount)}
                </span>
                <span className="flex items-center gap-1">
                  <MessageCircle size={12} strokeWidth={1.75} />
                  {formatCount(video.commentCount)}
                </span>
              </div>
            </div>
          </div>
        </Link>
      )}

      {creator && (
        <div className="mt-5 flex items-center gap-3 px-4">
          <Avatar src={creator.image ?? undefined} alt={creator.displayName ?? creator.username} size={40} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <span className="truncate text-label font-semibold text-ink">
                {creator.displayName ?? creator.username}
              </span>
              {creator.isVerified && <VerifiedBadge size={14} />}
            </div>
            <p className="text-caption text-ink-3">
              @{creator.username} · <span className="tabular-nums">{formatCount(creator.followerCount)}</span> followers
            </p>
          </div>
          {!isOwn && (
            <button
              type="button"
              onClick={() => toggle(creator.displayName ?? creator.username)}
              aria-pressed={following}
              disabled={busy}
              className={cn(
                "shrink-0 rounded-full px-4 py-2 text-label font-semibold transition-colors duration-state ease-calm active:scale-[0.98]",
                following ? "border border-line text-ink" : "bg-ink text-bg"
              )}
            >
              {following ? "Following" : "Follow"}
            </button>
          )}
        </div>
      )}

      {siblings.length > 0 && (
        <div className="mt-6">
          <h2 className="px-4 text-label font-semibold text-ink-2">More products</h2>
          <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto px-4 pb-2">
            {siblings.map((s) => (
              <Link
                key={s.id}
                href={`/product/${s.id}`}
                className="w-32 shrink-0 overflow-hidden rounded-rmd border border-line bg-surface transition-colors duration-state ease-calm hover:bg-surface-2"
              >
                <div className="aspect-square w-full bg-surface-2">
                  {s.imageUrl ? (
                    <OptimizedImage src={s.imageUrl} alt="" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-ink-3">
                      <Package size={20} strokeWidth={1.5} aria-hidden />
                    </div>
                  )}
                </div>
                <div className="p-2">
                  <p className="truncate text-micro font-medium text-ink">{s.title}</p>
                  {s.price && (
                    <p className="mt-0.5 text-micro font-semibold tabular-nums text-ink-2">₹{s.price}</p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6 px-4 pb-4">
        <button
          type="button"
          onClick={() => setReportOpen(true)}
          className="flex items-center gap-1.5 text-caption text-ink-3 transition-colors duration-state ease-calm hover:text-ink-2"
        >
          <Flag size={14} strokeWidth={1.75} />
          Report
        </button>
      </div>

      <ReportSheet productId={reportOpen ? product.id : null} onOpenChange={setReportOpen} />
    </main>
  );
}