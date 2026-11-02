"use client";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { ChevronLeft, RefreshCw, TrendingUp, TriangleAlert } from "lucide-react";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
import { optimizedImageUrl } from "@/lib/image";
import type { Brand, Creator, Product, VideoPost } from "@/types";
import "./trending.css";

export type TrendingNextProps = {
  videos: VideoPost[];
  products: Array<Product & { videoId?: string }>;
  creators: Creator[];
  brands: Brand[];
  loadError?: boolean | null;
};

export function TrendingNext({ videos, products, creators, brands, loadError }: TrendingNextProps) {
  const router = useRouter();
  const goBack = useBack("/discover");
  const hasVideos = (videos || []).length > 0;
  const hasProducts = (products || []).length > 0;

  return (
    <div className="tr-root" role="main">
      <h1 className="sr-only">Trending</h1>
      <div className="tr-topbar">
        <button type="button" onClick={goBack} className="tr-backbtn" aria-label="Back">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
        <div className="tr-topbar-title">Trending</div>
      </div>

      {loadError ? (
        <div className="tr-empty">
          <TriangleAlert size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <p className="tr-empty-title">Something went wrong</p>
          <p className="tr-empty-sub">Trending couldn&apos;t load. Check your connection and try again.</p>
          <button type="button" onClick={() => router.refresh()} className="op-btn-accent" style={{ marginTop: 16 }}>
            <RefreshCw size={14} strokeWidth={2} />
            Retry
          </button>
        </div>
      ) : !hasVideos ? (
        <div className="tr-empty">
          <TrendingUp size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <p className="tr-empty-title">Nothing trending yet</p>
          <p className="tr-empty-sub">Videos with the most likes land here first.</p>
        </div>
      ) : (
        <>
          <section className="tr-section">
            <h2 className="tr-h2">Trending now</h2>
            <div className="tr-grid">
              {(videos || []).slice(0, 6).map((v) => (
                <button
                  key={v.id}
                  className="tr-card"
                  onClick={() => router.push(`/feed?v=${v.id}`)}
                  aria-label={`Video by ${v.creator?.displayName ?? v.creator?.username ?? "creator"}`}
                >
                  {v.posterUrl ? (
                    <OptimizedImage src={optimizedImageUrl(v.posterUrl, { width: 480 })} alt="" width={480} />
                  ) : null}
                  <span className="tr-scrim" />
                  <span className="tr-meta">
                    <span className="tr-card-creator">
                      <span>{v.creator?.displayName ?? v.creator?.username ?? ""}</span>
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          {hasProducts && (
            <section className="tr-section">
              <h2 className="tr-h2">Trending products</h2>
              <div className="tr-product-grid">
                {products.slice(0, 4).map((p) => (
                  <button key={p.id} className="tr-product-card" onClick={() => router.push(`/product/${p.id}`)}>
                    <span className="tr-product-img">
                      {p.imageUrl ? <OptimizedImage src={optimizedImageUrl(p.imageUrl, { width: 480 })} alt="" width={480} /> : null}
                    </span>
                    <span className="tr-product-meta">
                      <span className="tr-product-title">{p.title}</span>
                      {p.brand && <span className="tr-product-brand">{p.brand}</span>}
                      {p.price && <span className="tr-product-price">₹{p.price}</span>}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {creators?.length > 0 && (
            <section className="tr-section">
              <h2 className="tr-h2">Top creators</h2>
              <div className="tr-rail">
                {creators.slice(0, 8).map((c) => (
                  <button key={c.id} className="tr-rail-item" onClick={() => router.push(`/creator/${c.id}`)}>
                    <span className="tr-rail-avatar">
                      {c.avatarUrl ? (
                        <OptimizedImage src={optimizedImageUrl(c.avatarUrl, { width: 112, height: 112, fit: "cover" })} alt="" width={56} height={56} />
                      ) : (
                        <span style={{ fontSize: 20, fontWeight: 700 }}>{(c.displayName || "?").charAt(0).toUpperCase()}</span>
                      )}
                    </span>
                    <span className="tr-rail-name">{c.displayName}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {brands?.length > 0 && (
            <section className="tr-section">
              <h2 className="tr-h2">Top brands</h2>
              <div className="tr-rail">
                {brands.slice(0, 8).map((b) => (
                  <button key={b.id} className="tr-rail-item" onClick={() => router.push(`/brand/${b.id}`)}>
                    <span className="tr-rail-avatar">
                      <OptimizedImage src={optimizedImageUrl(b.logoUrl, { width: 112, height: 112, fit: "cover" })} alt={b.name} width={56} height={56} />
                    </span>
                    <span className="tr-rail-name">{b.name}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
