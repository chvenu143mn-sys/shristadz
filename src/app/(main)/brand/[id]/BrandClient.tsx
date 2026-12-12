"use client";

import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { FileQuestion, Heart, Share2, ShoppingBag } from "lucide-react";
import type { Brand, VideoPost } from "@/types";
import { useShare } from "@/hooks/useShare";
import { useFollow } from "@/hooks/useFollow";
import { brandShareUrl } from "@/lib/share";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
import { optimizedImageUrl } from "@/lib/image";
import { VerifiedBadge } from "@/lib/ui/Badge";
import { formatCount } from "@/utils/format";
import { PostDealSheet } from "./PostDealSheet";
import { useContent } from "@/lib/use-content";
import "@/features/brand/brand.css";

export default function BrandProfilePage({
  brand,
  videos,
  viewerId,
  initialFollowing,
}: {
  brand: Brand | null;
  videos: VideoPost[];
  viewerId: string | null;
  initialFollowing: boolean;
}) {
  const router = useRouter();
  const { entries: t } = useContent({
    "states.brand_empty_title": "No videos yet",
    "states.brand_empty_sub": "Check back soon.",
    "states.brand_back_feed": "Back to feed",
  });
  const goBack = useBack();
  const share = useShare();
  const { following, toggle, isOwn, busy } = useFollow(brand?.id, {
    initial: initialFollowing,
    viewerId,
  });

  if (!brand) {
    return (
      <div className="br-root">
        <div className="br-notfound">
          <FileQuestion size={40} strokeWidth={1.5} aria-hidden="true" />
          <p className="br-notfound-title">Brand not found</p>
          <button type="button" onClick={goBack} className="br-notfound-btn">
            Go back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="br-root">
      <header className="br-topbar">
        <div className="br-topbar-left">
          <button type="button" onClick={goBack} className="br-backbtn" aria-label="Back">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <span className="br-topbar-title">{brand.name}</span>
        </div>
        <button
          type="button"
          aria-label="Share"
          onClick={() => share({ title: `${brand.name} on Getnayi`, url: brandShareUrl(brand.id) })}
          className="br-iconbtn"
        >
          <Share2 size={18} strokeWidth={1.75} />
        </button>
      </header>

      <section className="br-head">
        <div className="br-top">
          <span className="br-mark" aria-hidden="true">
            {brand.logoUrl ? (
              <OptimizedImage src={optimizedImageUrl(brand.logoUrl, { width: 148 })} alt="" width={74} />
            ) : (
              brand.name.slice(0, 1).toUpperCase()
            )}
          </span>

          <div className="br-top__id">
            <h1 className="br-name">
              <span className="br-name-text">{brand.name}</span>
              {brand.verified && <VerifiedBadge size={15} />}
            </h1>

            <p className="br-sub">
              {brand.categories.length > 0 ? brand.categories.join(" · ") : "Brand"}
            </p>

            <div className="br-stats">
              <div className="br-stat">
                <b>{formatCount(Number(brand.followers) || 0)}</b>
                <span>followers</span>
              </div>
              <div className="br-stat">
                <b>{brand.postCount ?? videos.length}</b>
                <span>reviews</span>
              </div>
            </div>
          </div>
        </div>

        {brand.description && <p className="br-about">{brand.description}</p>}

        <div className="br-actions">
          {isOwn ? (
            <PostDealSheet />
          ) : (
            <button
              type="button"
              onClick={() => toggle(brand.name)}
              aria-pressed={following}
              disabled={busy}
              className={`br-btn-follow br-actions__main ${
                following ? "br-btn-follow--following" : "br-btn-follow--primary"
              }`}
            >
              {following ? "Following" : "Follow"}
            </button>
          )}
        </div>
      </section>

      <div className="br-sec">
        <h2>Reviewed from this brand</h2>
        {brand.website ? (
          <a href={brand.website} target="_blank" rel="noopener noreferrer nofollow">
            {brand.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
          </a>
        ) : (
          <span>{videos.length} videos</span>
        )}
      </div>

      {videos.length > 0 ? (
        <div className="br-grid">
          {videos.map((v) => (
            <button key={v.id} type="button" onClick={() => router.push(`/feed?v=${v.id}`)} className="br-tile">
              <span className="br-tile-poster">
                <OptimizedImage src={optimizedImageUrl(v.posterUrl, { width: 320 })} alt="" width={320} />
              </span>
              <span className="br-tile-meta">
                <span className="br-tile-title">{v.product.title}</span>
                <span className="br-tile-like">
                  <Heart size={11} strokeWidth={2} fill="currentColor" aria-hidden="true" />
                  {formatCount(v.likes)}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="br-empty">
          <ShoppingBag size={40} strokeWidth={1.5} aria-hidden="true" />
          <p className="br-empty-title">{t["states.brand_empty_title"]}</p>
          <p className="br-empty-sub">{t["states.brand_empty_sub"]}</p>
          <button type="button" className="br-empty-btn" onClick={() => router.push("/feed")}>
            {t["states.brand_back_feed"]}
          </button>
        </div>
      )}
    </div>
  );
}
