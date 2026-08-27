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
import { DupesSection } from "@/features/products/DupesSection";
import { ProductQA } from "@/features/products/ProductQA";
import { HINGLISH } from "@/lib/copy";
import { useToast } from "@/components/ui/Toast";
import { useCompare } from "@/features/products/compareStore";
import "@/features/product/product.css";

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

  const nonAffiliateDisclosure =
    video?.disclosure && !(video.disclosure === "AFFILIATE" && product.isAffiliate)
      ? disclosureLabel(video.disclosure)
      : null;

  const linkChecked = checkedLabel(product.urlCheckedAt);
  const storeApproved = product.store?.approved ?? false;
  const linkUnavailable = product.url && !product.store;

  return (
    <div className="pd-root">
      <div className="pd-shell">
        <div className="pd-hero">
          {imageSrc ? (
            <OptimizedImage src={imageSrc} alt={product.title} aspectRatio="1/1" priority />
          ) : (
            <div className="pd-hero-fallback">
              <Package size={40} strokeWidth={1.5} aria-hidden />
            </div>
          )}
        </div>

        <div className="pd-head">
          <h1 className="pd-title">{product.title}</h1>
          {product.price && <p className="pd-price">{formatPrice(product.price)}</p>}
          <p className="pd-price-note">Price as shown by the creator — may have changed at the store</p>
        </div>

        {product.isAffiliate && <p className="pd-affiliate-note">Affiliate link — the creator may earn a commission</p>}

        {nonAffiliateDisclosure && (
          <div className="pd-disclosure">
            <span className="pd-chip">
              <ShieldCheck size={12} strokeWidth={1.75} />
              {nonAffiliateDisclosure}
            </span>
          </div>
        )}

        {(product.goodFor || product.skipIf) && (
          <div className="pd-verdict">
            {product.goodFor && (
              <p>
                <strong>Good for:</strong> {product.goodFor}
              </p>
            )}
            {product.skipIf && (
              <p>
                <strong>Skip if:</strong> {product.skipIf}
              </p>
            )}
          </div>
        )}

        {product.description && <p className="pd-desc">{product.description}</p>}

        {linkUnavailable && <p className="pd-unavailable">The product link for this item is no longer available.</p>}

        {product.url && product.store && storeApproved && (
          <div className="pd-cta-wrap">
            <a
              href={`/api/r/affiliate?to=${encodeURIComponent(product.url)}&productId=${encodeURIComponent(product.id)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="pd-btn-primary"
            >
              {product.store.ctaLabel}
              <ArrowUpRight size={16} strokeWidth={1.75} />
            </a>
            <p className="pd-cta-sub">
              You&rsquo;ll complete your order on <strong>{product.store.domain}</strong>
              {linkChecked && (
                <span className="pd-cta-badge">
                  <ShieldCheck size={11} strokeWidth={1.75} />
                  {linkChecked}
                </span>
              )}
            </p>
            <div className="pd-cta-actions">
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
                className={`pd-btn-secondary ${alertDone ? "pd-btn-secondary--active" : ""}`}
                style={alertDone ? { opacity: 1, background: "#1B1F26", color: "rgba(244,245,247,.46)", borderColor: "rgba(255,255,255,.08)" } : undefined}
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
                className={`pd-btn-secondary ${inCompare(product.id) ? "pd-btn-secondary--active" : ""}`}
              >
                <Scale size={14} />
                {inCompare(product.id) ? "In compare" : "Compare karo"}
              </button>
            </div>
          </div>
        )}

        {product.url && product.store && !storeApproved && (
          <div className="pd-cta-wrap">
            <p className="pd-notice">
              <ShieldCheck size={14} strokeWidth={1.75} />
              <span>This seller hasn&rsquo;t been reviewed yet. Check prices and delivery details on their site before ordering.</span>
            </p>
            <p className="pd-cta-sub">
              Link takes you to <strong>{product.store.domain}</strong>
            </p>
          </div>
        )}

        {video && (
          <Link href={`/video/${video.id}`} className="pd-video-card">
            {video.thumbnailUrl && (
              <div className="pd-video-thumb">
                <OptimizedImage src={video.thumbnailUrl} alt="" aspectRatio="16/9" />
              </div>
            )}
            <div className="pd-video-meta">
              <p className="pd-video-title">{video.title}</p>
              <div className="pd-video-stats">
                {video.duration != null && <span>{formatDuration(video.duration)}</span>}
                <span>
                  <Eye size={12} strokeWidth={1.75} />
                  {formatCount(video.viewCount)}
                </span>
                <span>
                  <Heart size={12} strokeWidth={1.75} />
                  {formatCount(video.likeCount)}
                </span>
                <span>
                  <MessageCircle size={12} strokeWidth={1.75} />
                  {formatCount(video.commentCount)}
                </span>
              </div>
            </div>
          </Link>
        )}

        {creator && (
          <div className="pd-creator-row">
            <Avatar src={creator.image ?? undefined} alt={creator.displayName ?? creator.username} size={40} />
            <div className="pd-creator-main">
              <span className="pd-creator-name">
                {creator.displayName ?? creator.username}
                {creator.isVerified && <VerifiedBadge size={14} />}
              </span>
              <span className="pd-creator-handle">
                @{creator.username} · <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatCount(creator.followerCount)}</span> followers
              </span>
            </div>
            {!isOwn && (
              <button
                type="button"
                onClick={() => toggle(creator.displayName ?? creator.username)}
                aria-pressed={following}
                disabled={busy}
                className={`pd-btn-follow ${following ? "pd-btn-follow--following" : "pd-btn-follow--primary"}`}
              >
                {following ? "Following" : "Follow"}
              </button>
            )}
          </div>
        )}

        {siblings.length > 0 && (
          <div className="pd-siblings">
            <h2 className="pd-siblings-head">{HINGLISH.moreProducts}</h2>
            <p className="pd-siblings-sub">{HINGLISH.moreProductsSub}</p>
            <div className="pd-siblings-rail">
              {siblings.map((s) => (
                <Link key={s.id} href={`/product/${s.id}`} className="pd-sibling-card">
                  <span className="pd-sibling-img">
                    {s.imageUrl ? (
                      <OptimizedImage src={s.imageUrl} alt="" />
                    ) : (
                      <Package size={20} strokeWidth={1.5} aria-hidden style={{ color: "rgba(244,245,247,.46)" }} />
                    )}
                  </span>
                  <span className="pd-sibling-meta">
                    <span className="pd-sibling-title">{s.title}</span>
                    {s.price && <span className="pd-sibling-price">{formatPrice(s.price)}</span>}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="pd-dupes">
          <DupesSection productId={product.id} currentPrice={product.price} />
        </div>

        <div className="pd-qa">
          <ProductQA productId={product.id} />
        </div>

        <div className="pd-report">
          <button type="button" onClick={() => setReportOpen(true)} className="pd-report-btn">
            <Flag size={14} strokeWidth={1.75} />
            Report
          </button>
        </div>

        <ReportSheet productId={reportOpen ? product.id : null} onOpenChange={setReportOpen} />
      </div>
    </div>
  );
}
