"use client";


import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { FileQuestion, Heart, Share2, ShoppingBag } from "lucide-react";
import type { Brand, VideoPost } from "@/types";
import { useShare } from "@/hooks/useShare";
import { useFollow } from "@/hooks/useFollow";
import { brandShareUrl } from "@/lib/share";
import { Avatar } from "@/lib/ui/Avatar";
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
          <FileQuestion size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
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
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6" /></svg>
          </button>
          <span className="br-topbar-title" style={{ fontSize: 20, fontWeight: 750, letterSpacing: "-0.015em" }}>{brand.name}</span>
        </div>
        {isOwn && <PostDealSheet />}
        <button
          type="button"
          aria-label="Share"
          onClick={() => share({ title: `${brand.name} on Getnayi`, url: brandShareUrl(brand.id) })}
          className="br-iconbtn"
        >
          <Share2 size={20} strokeWidth={1.75} />
        </button>
      </header>

      <div className="br-center">
        <div className="br-avatar-wrap">
          {brand.logoUrl ? (
            <Avatar src={brand.logoUrl} alt={brand.name} size={84} className="br-avatar" />
          ) : (
            <span className="br-avatar-fallback">{brand.name.slice(0, 1).toUpperCase()}</span>
          )}
          {brand.verified && (
            <span className="br-verified-badge" aria-hidden>
              <VerifiedBadge size={14} />
            </span>
          )}
        </div>
        <h1 className="br-name">
          {brand.name}
          {brand.verified && <VerifiedBadge size={15} />}
        </h1>
        {brand.verified && <span className="br-verified-line">Verified Official Partner</span>}
        <p className="br-desc">{brand.description}</p>

        <div className="br-follow-row">
          {!isOwn && (
            <button
              type="button"
              onClick={() => toggle(brand.name)}
              aria-pressed={following}
              disabled={busy}
              className={`br-btn-follow ${following ? "br-btn-follow--following" : "br-btn-follow--primary"}`}
            >
              {following ? "Following" : "Follow"}
            </button>
          )}
        </div>
      </div>

      <div className="br-stats">
        <div className="br-stat">
          <strong>{formatCount(Number(brand.followers) || 0)}</strong>
          <span>Followers</span>
        </div>
        <div className="br-stat">
          <strong>{brand.postCount ?? videos.length}</strong>
          <span>Videos</span>
        </div>
      </div>

      <div className="br-tabbar">
        <Heart size={16} strokeWidth={1.75} style={{ color: "rgba(255,255,255,.48)" }} />
        <span className="br-tabbar-label">Product videos</span>
      </div>

      <div className="br-grid">
        {videos.map((v) => (
          <button key={v.id} type="button" onClick={() => router.push(`/feed?v=${v.id}`)} className="br-tile">
            <OptimizedImage src={optimizedImageUrl(v.posterUrl, { width: 320 })} alt="" width={320} />
            <span className="br-tile-scrim">
              <span className="br-tile-title">{v.product.title}</span>
            </span>
          </button>
        ))}
      </div>

      {videos.length === 0 && (
        <div className="br-empty">
          <ShoppingBag size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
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
