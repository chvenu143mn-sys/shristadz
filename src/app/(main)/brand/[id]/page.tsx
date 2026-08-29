"use client";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";

import { useEffect, useState, use } from "react";
import { useRouter } from "next/navigation";
import { Share2, Heart } from "lucide-react";
import { apiBrandCard, apiVideo } from "@/features/feed/mappers";
import type { Brand, VideoPost } from "@/types";
import { useShare } from "@/hooks/useShare";
import { useFollow } from "@/hooks/useFollow";
import { brandShareUrl } from "@/lib/share";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import "@/features/brand/brand.css";

export default function BrandProfilePage(props: { params: Promise<{ id: string }> }) {
  const params = use(props.params);
  const { id } = params;
  const router = useRouter();
  const share = useShare();
  const [brand, setBrand] = useState<Brand | null | undefined>(undefined);
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const { following, toggle, isOwn, busy } = useFollow(brand?.id);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/brands/${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled || !json?.brand) return;
        setBrand(apiBrandCard(json.brand));
        setVideos((json.videos ?? []).map(apiVideo));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (brand === undefined) {
    return (
      <div className="br-root">
        <div className="br-loading">Loading…</div>
      </div>
    );
  }

  if (!brand) {
    return (
      <div className="br-root">
        <div className="br-notfound">
          <p className="br-notfound-title">Brand not found</p>
          <button type="button" onClick={() => router.back()} className="br-notfound-btn">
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
          <button type="button" onClick={() => router.back()} className="br-backbtn" aria-label="Back">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6" /></svg>
          </button>
          <span className="br-topbar-title">{brand.name}</span>
        </div>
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
          <strong>{brand.followers}</strong>
          <span>Followers</span>
        </div>
        <div className="br-stat">
          <strong>{videos.length}+</strong>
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
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v.posterUrl} alt="" />
            <span className="br-tile-scrim">
              <span className="br-tile-title">{v.product.title}</span>
            </span>
          </button>
        ))}
      </div>

      {videos.length === 0 && (
        <div className="br-empty">
          <DiscoveryPath size={100} variant="saved" />
          <p className="br-empty-title">No videos yet</p>
          <p className="br-empty-sub">Check back soon.</p>
        </div>
      )}
    </div>
  );
}
