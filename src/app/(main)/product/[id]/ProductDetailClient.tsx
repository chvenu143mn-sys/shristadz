"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Package, Flag, Eye, Heart, MessageCircle, ArrowUpRight, ShieldCheck, Bell, BellRing, Scale } from "lucide-react";
import type { ProductDetail } from "@/features/products/productDetail";
import { checkedLabel, disclosureLabel } from "@/lib/product-url";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { useFollow } from "@/hooks/useFollow";
import { formatCount, formatPrice } from "@/utils/format";
import { cn } from "@/utils/cn";
import { DupesSection } from "@/features/products/DupesSection";
import { ProductQA } from "@/features/products/ProductQA";
import { HINGLISH } from "@/lib/copy";
import { useToast } from "@/components/ui/Toast";
import { useCompare } from "@/features/products/compareStore";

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
  const [alertDone, setAlertDone] = useState(false);
  const [alertBusy, setAlertBusy] = useState(false);
  const { toast } = useToast();
  const { has: inCompare, toggle: toggleCompare, count: compareCount } = useCompare();

  const imageSrc = product.imageUrl ?? video?.thumbnailUrl ?? null;

  // Non-affiliate disclosures (self-purchased, paid partnership) surface as labelled
  // chips in the trust section; the affiliate line is rendered beside the CTA.
  const nonAffiliateDisclosure =
    video?.disclosure && !(video.disclosure === "AFFILIATE" && product.isAffiliate)
      ? disclosureLabel(video.disclosure)
      : null;

  const linkChecked = checkedLabel(product.urlCheckedAt);
  const storeApproved = product.store?.approved ?? false;
  const linkUnavailable = product.url && !product.store;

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
          <p className="mt-1 text-title font-bold tabular-nums text-ink">{formatPrice(product.price)}</p>
        )}
        <p className="mt-0.5 text-caption text-ink-3">
          Price as shown by the creator — may have changed at the store
        </p>
      </div>

      {product.isAffiliate && (
        <p className="px-4 pt-1.5 text-caption text-ink-3">
          Affiliate link — the creator may earn a commission
        </p>
      )}

      {nonAffiliateDisclosure && (
        <div className="px-4 pt-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-micro font-medium text-ink-2">
            <ShieldCheck size={12} strokeWidth={1.75} />
            {nonAffiliateDisclosure}
          </span>
        </div>
      )}

      {(product.goodFor || product.skipIf) && (
        <div className="mx-4 mt-4 space-y-1.5 rounded-rmd bg-surface-2 p-3.5">
          {product.goodFor && (
            <p className="text-body leading-snug text-ink-2">
              <span className="font-semibold text-ink">Good for:</span> {product.goodFor}
            </p>
          )}
          {product.skipIf && (
            <p className="text-body leading-snug text-ink-2">
              <span className="font-semibold text-ink">Skip if:</span> {product.skipIf}
            </p>
          )}
        </div>
      )}

      {product.description && (
        <p className="px-4 pt-3 text-body leading-relaxed text-ink-2">{product.description}</p>
      )}

      {linkUnavailable && (
        <p className="mx-4 mt-4 text-caption text-ink-3">
          The product link for this item is no longer available.
        </p>
      )}

      {product.url && product.store && storeApproved && (
        <div className="mx-4 mt-4">
          <a
            href={`/api/r/affiliate?to=${encodeURIComponent(product.url)}&productId=${encodeURIComponent(product.id)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-12 items-center justify-center gap-2 rounded-rmd bg-accent text-label font-semibold text-accent-ink transition-all duration-state ease-calm hover:bg-accent-hover active:scale-[0.98]"
          >
            {product.store.ctaLabel}
            <ArrowUpRight size={16} strokeWidth={1.75} />
          </a>
          <p className="mt-2 text-center text-caption text-ink-3">
            You&rsquo;ll complete your order on <span className="text-ink-2">{product.store.domain}</span>
            {linkChecked && (
              <span className="ml-1.5 inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-micro font-medium">
                <ShieldCheck size={11} strokeWidth={1.75} />
                {linkChecked}
              </span>
            )}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={alertDone || alertBusy}
              onClick={async () => {
                if (alertDone) return;
                setAlertBusy(true);
                try {
                  const res = await fetch("/api/alerts", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ productId: product.id, targetPrice: product.price }),
                  });
                  if (res.status === 401) {
                    toast("Login karke alert lagao");
                    return;
                  }
                  if (res.ok) {
                    setAlertDone(true);
                    toast("Price alert set · Daam gire to batao");
                  } else toast("Alert failed");
                } finally {
                  setAlertBusy(false);
                }
              }}
              className={cn(
                "flex h-9 items-center justify-center gap-1.5 rounded-rmd border text-micro font-semibold transition-colors active:scale-[0.98]",
                alertDone ? "border-line bg-surface-2 text-ink-3" : "border-line bg-surface text-ink hover:bg-surface-2"
              )}
            >
              {alertDone ? <BellRing size={14} /> : <Bell size={14} />}
              {alertDone ? "Alert set" : alertBusy ? "..." : "Price drop · Daam gire to batao"}
            </button>
            <button
              type="button"
              onClick={() => {
                toggleCompare(product.id);
                toast(inCompare(product.id) ? "Compare se hata diya" : `Added to compare (${compareCount + (inCompare(product.id) ? -1 : 1)}/3)`);
              }}
              className={cn(
                "flex h-9 items-center justify-center gap-1.5 rounded-rmd border text-micro font-semibold transition-colors active:scale-[0.98]",
                inCompare(product.id) ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink hover:bg-surface-2"
              )}
            >
              <Scale size={14} />
              {inCompare(product.id) ? "In compare" : "Compare karo"}
            </button>
          </div>
        </div>
      )}

      {product.url && product.store && !storeApproved && (
        <div className="mx-4 mt-4">
          <p className="flex items-start gap-2 rounded-rmd border border-line bg-surface p-3.5 text-caption text-ink-2">
            <ShieldCheck size={14} strokeWidth={1.75} className="mt-0.5 shrink-0 text-ink-3" />
            <span>
              This seller hasn&rsquo;t been reviewed yet. Check prices and delivery details on their site
              before ordering.
            </span>
          </p>
          <p className="mt-2 text-center text-caption text-ink-3">
            Link takes you to <span className="text-ink-2">{product.store.domain}</span>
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
          <h2 className="px-4 text-label font-semibold text-ink-2">{HINGLISH.moreProducts}</h2>
          <p className="px-4 text-micro text-ink-3">{HINGLISH.moreProductsSub}</p>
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
                    <p className="mt-0.5 text-micro font-semibold tabular-nums text-ink-2">{formatPrice(s.price)}</p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      <DupesSection productId={product.id} currentPrice={product.price} />

      <ProductQA productId={product.id} />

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