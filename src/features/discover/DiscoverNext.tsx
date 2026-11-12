"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Compass, Flame, RefreshCw, Search, TriangleAlert, X } from "lucide-react";
import { useBack } from "@/hooks/useBack";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
import { optimizedImageUrl } from "@/lib/image";
import type { Brand, Category, Creator, Product, VideoPost } from "@/types";
import "./discover.css";

export type DiscoverNextProps = {
  videos: VideoPost[];
  newest: VideoPost[];
  products: Array<Product & { videoId?: string }>;
  creators: Creator[];
  brands: Brand[];
  categories: Category[];
  loadError?: boolean | null;
  /** Canonical creator capability of the viewer (flow state). Gates the empty-state copy. */
  canUpload: boolean;
};

export function DiscoverNext({ videos, newest, products, creators, brands, categories, loadError, canUpload }: DiscoverNextProps) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const hero = videos?.[0];
  const rail = (videos || []).slice(1, 9);
  const shop = (products || []).slice(0, 6);
  const fresh = (newest || []).slice(0, 6);
  const onSearch = () => {
    if (q.trim()) router.push(`/search/results?q=${encodeURIComponent(q.trim())}`);
  };
  const goBack = useBack();

  return (
    <div className="dc-root" role="main">
      <h1 className="sr-only">Discover</h1>
      <div className="dc-topbar">
        <button type="button" onClick={goBack} className="dc-backbtn" aria-label="Back">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
        <div className="dc-search">
          <Search size={16} strokeWidth={1.75} style={{ color: "var(--dc-ink-3)", flex: "none" }} aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Products, creators, brands" onKeyDown={(e) => e.key === "Enter" && onSearch()} aria-label="Search" />
          {q.length > 0 ? (
            <button type="button" onClick={() => setQ("")} className="dc-iconbtn" aria-label="Clear search">
              <X size={18} strokeWidth={1.75} />
            </button>
          ) : (
            <button type="button" onClick={onSearch} className="dc-iconbtn" aria-label="Search">
              <Search size={18} strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>

      <div className="dc-cats" role="list">
        <button className="dc-cat" onClick={() => router.push("/deals")}>
          <span className="dc-cat-img" aria-hidden>
            <span className="dc-cat-fallback">%</span>
          </span>
          <span className="dc-cat-label">Deals</span>
        </button>
      </div>

      {categories?.length > 0 && (
        <div className="dc-cats" role="list">
          {categories.slice(0, 6).map((c) => (
            <button key={c.id} className="dc-cat" onClick={() => router.push(`/category/${c.id}`)}>
              <span className="dc-cat-img" aria-hidden>
                {c.imageUrl ? (
                  <OptimizedImage src={optimizedImageUrl(c.imageUrl, { width: 120, height: 120, fit: "cover" })} alt="" width={60} height={60} />
                ) : (
                  <span className="dc-cat-fallback">{String(c.label ?? "?").charAt(0).toUpperCase()}</span>
                )}
              </span>
              <span className="dc-cat-label">{c.label}</span>
            </button>
          ))}
        </div>
      )}

      {hero && (
        <section className="dc-section">
          <div className="dc-shell">
            <h2 className="dc-h2">
              <Flame size={16} strokeWidth={2} style={{ color: "var(--dc-ink)" }} />
              Top this week
            </h2>
          </div>
          <div className="dc-grid-hero">
            <button type="button" className="dc-hero" onClick={() => router.push(`/feed?v=${hero.id}`)}>
              <OptimizedImage src={optimizedImageUrl(hero.posterUrl, { width: 480 })} alt="" width={480} />
              <span className="dc-rank">#1</span>
              <span className="dc-scrim" />
              <span className="dc-meta">
                <span className="dc-creator">{hero.creator?.displayName || hero.creator?.username}</span>
              </span>
            </button>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {(videos || []).slice(1, 3).map((v, i) => (
                <button key={v.id} type="button" className="dc-hero" style={{ flex: 1 }} onClick={() => router.push(`/feed?v=${v.id}`)}>
                  <OptimizedImage src={optimizedImageUrl(v.posterUrl, { width: 320 })} alt="" width={320} />
                  <span className="dc-rank">#{i + 2}</span>
                  <span className="dc-scrim" />
                </button>
              ))}
            </div>
          </div>
          <div className="dc-rail">
            {rail.map((v, i) => (
              <button key={v.id} type="button" className="dc-rail-card" onClick={() => router.push(`/feed?v=${v.id}`)}>
                <OptimizedImage src={optimizedImageUrl(v.posterUrl, { width: 320 })} alt="" width={320} />
                <span className="dc-rank">#{i + 2}</span>
                <span className="dc-scrim" />
              </button>
            ))}
          </div>
        </section>
      )}

      {shop.length > 0 && (
        <section className="dc-section">
          <div className="dc-shell dc-shell--row">
            <h2 className="dc-h2">Shop the look</h2>
            <button type="button" className="dc-seeall" onClick={() => router.push("/trending")}>See all</button>
          </div>
          <div className="dc-shop">
            {shop.map((p) => (
              <button key={p.id} type="button" className="dc-shop-card" onClick={() => router.push(`/product/${p.id}`)}>
                <span className="dc-shop-img">
                  {p.imageUrl ? <OptimizedImage src={optimizedImageUrl(p.imageUrl, { width: 480 })} alt="" width={480} /> : null}
                </span>
                <span className="dc-shop-meta">
                  <span className="dc-shop-title">{p.title}</span>
                  <span className="dc-shop-price">₹{p.price}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {fresh.length > 0 && (
        <section className="dc-section">
          <div className="dc-shell dc-shell--row">
            <h2 className="dc-h2">Fresh drop</h2>
            <button type="button" className="dc-seeall" onClick={() => router.push("/categories")}>See all</button>
          </div>
          <div className="dc-rail">
            {fresh.map((v) => (
              <button key={v.id} type="button" className="dc-rail-card" onClick={() => router.push(`/feed?v=${v.id}`)}>
                {v.posterUrl ? (
                  <OptimizedImage src={optimizedImageUrl(v.posterUrl, { width: 320 })} alt="" width={320} />
                ) : null}
                <span className="dc-scrim" />
              </button>
            ))}
          </div>
        </section>
      )}

      {creators?.length > 0 && (
        <section className="dc-section">
          <div className="dc-shell dc-shell--row">
            <h2 className="dc-h2">Creators to follow</h2>
            <button type="button" className="dc-seeall" onClick={() => router.push("/search?tab=creators")}>See all</button>
          </div>
          <div className="dc-rail">
            {creators.slice(0, 8).map((c) => (
              <button key={c.id} type="button" className="dc-rail-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "12px" }} onClick={() => router.push(`/creator/${c.id}`)}>
                {c.avatarUrl ? (
                  <OptimizedImage src={optimizedImageUrl(c.avatarUrl, { width: 96, height: 96, fit: "cover" })} alt="" width={48} height={48} className="h-12 w-12 rounded-full object-cover" />
                ) : (
                  <span style={{ width: "48px", height: "48px", borderRadius: "50%", background: "var(--dc-surface-2)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 16, color: "var(--dc-ink-3)" }}>{(c.displayName || "?").charAt(0).toUpperCase()}</span>
                )}
                <span style={{ marginTop: "8px", fontSize: "12px", fontWeight: 700, color: "var(--dc-ink)" }}>{c.displayName}</span>
                <span style={{ fontSize: "11px", color: "var(--dc-ink-3)" }}>{c.followers} followers</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {loadError && (!videos || videos.length === 0) && (
        <div className="dc-empty" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 16px" }}>
          <TriangleAlert size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <p className="dc-empty-title">Something went wrong</p>
          <p className="dc-empty-sub">Discover couldn&apos;t load. Check your connection and try again.</p>
          <button type="button" onClick={() => router.refresh()} className="op-btn-accent" style={{ marginTop: 16 }}>
            <RefreshCw size={14} strokeWidth={2} />
            Retry
          </button>
        </div>
      )}

      {!loadError && (!videos || videos.length === 0) && (
        <div className="dc-empty" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 16px" }}>
          <Compass size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <p className="dc-empty-title">Discover is empty</p>
          <p className="dc-empty-sub">
          {canUpload ? "Upload a video to see it here." : "New product reviews appear here."}
        </p>
        </div>
      )}
    </div>
  );
}
