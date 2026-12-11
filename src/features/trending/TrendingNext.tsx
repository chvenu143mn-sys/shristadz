"use client";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { ArrowRight, BadgeCheck, ChevronLeft, RefreshCw, TrendingUp, TriangleAlert } from "lucide-react";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
import { optimizedImageUrl } from "@/lib/image";
import { formatCount, formatPrice } from "@/utils/format";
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
  const ranked = videos || [];
  const shelf = (products || []).slice(0, 8);
  const people = (creators || []).slice(0, 6);
  const marks = (brands || []).slice(0, 6);

  return (
    <div className="tr-root" role="main">
      <header className="tr-bar">
        <button type="button" onClick={goBack} className="tr-backbtn" aria-label="Back">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
      </header>

      <div className="tr-head">
        <h1 className="tr-h">Trending</h1>
        <p className="tr-sub">What India watched and argued about today. Ranked by likes, not views.</p>
      </div>

      {loadError ? (
        <div className="tr-empty">
          <TriangleAlert size={40} strokeWidth={1.5} aria-hidden="true" />
          <p className="tr-empty__t">Something went wrong</p>
          <p className="tr-empty__s">Trending couldn&apos;t load. Check your connection and try again.</p>
          <button type="button" onClick={() => router.refresh()} className="tr-empty__cta">
            <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : ranked.length === 0 ? (
        <div className="tr-empty">
          <TrendingUp size={40} strokeWidth={1.5} aria-hidden="true" />
          <p className="tr-empty__t">Nothing trending yet</p>
          <p className="tr-empty__s">Videos with the most likes land here first.</p>
        </div>
      ) : (
        <>
          <section className="tr-grp">
            <div className="tr-grp__t">
              Videos <span>{ranked.length} ranked</span>
            </div>
            <ol className="tr-rank">
              {ranked.map((v, i) => (
                <li key={v.id}>
                  <button type="button" className="tr-rank__row" onClick={() => router.push(`/feed?v=${v.id}`)}>
                    <span className="tr-num tr-rank__n">{String(i + 1).padStart(2, "0")}</span>
                    <span className="tr-rank__tag">{v.caption || v.product?.title || "Untitled"}</span>
                    <span className="tr-rank__meta">{formatCount(Number(v.likes) || 0)} likes</span>
                    <ArrowRight aria-hidden="true" className="tr-rank__go" />
                  </button>
                </li>
              ))}
            </ol>
          </section>

          {shelf.length > 0 && (
            <section className="tr-grp">
              <div className="tr-grp__t">
                Products <span>{shelf.length} in the mix</span>
              </div>
              <ul className="tr-list">
                {shelf.map((p) => (
                  <li key={p.id}>
                    <button type="button" className="tr-prod" onClick={() => router.push(`/product/${p.id}`)}>
                      <span className="tr-prod__img">
                        {p.imageUrl ? (
                          <OptimizedImage
                            src={optimizedImageUrl(p.imageUrl, { width: 160, height: 160, fit: "cover" })}
                            alt=""
                            width={52}
                            height={52}
                          />
                        ) : null}
                      </span>
                      <span className="tr-prod__id">
                        <b>{p.title}</b>
                        <span>{p.brand}</span>
                      </span>
                      {p.price ? <span className="tr-prod__price">{formatPrice(p.price)}</span> : null}
                      <ArrowRight aria-hidden="true" className="tr-prod__go" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {people.length > 0 && (
            <section className="tr-grp">
              <div className="tr-grp__t">
                Creators <span>most followed</span>
              </div>
              <ul className="tr-people">
                {people.map((c) => (
                  <li key={c.id}>
                    <button type="button" className="tr-person" onClick={() => router.push(`/creator/${c.id}`)}>
                      <span className="tr-person__ava">
                        {c.avatarUrl ? (
                          <OptimizedImage
                            src={optimizedImageUrl(c.avatarUrl, { width: 128, height: 128, fit: "cover" })}
                            alt=""
                            width={48}
                            height={48}
                          />
                        ) : (
                          <span className="tr-person__fallback">
                            {(c.displayName || c.username || "?").charAt(0).toUpperCase()}
                          </span>
                        )}
                      </span>
                      <span className="tr-person__id">
                        <b>
                          @{c.username}
                          {c.verified ? (
                            <span className="tr-verified" aria-label="Verified">
                              <BadgeCheck size={10} strokeWidth={3} aria-hidden="true" />
                            </span>
                          ) : null}
                        </b>
                        <span>{formatCount(Number(c.followers) || 0)} followers</span>
                      </span>
                      <ArrowRight aria-hidden="true" className="tr-person__go" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {marks.length > 0 && (
            <section className="tr-grp">
              <div className="tr-grp__t">
                Brands <span>on the shelf</span>
              </div>
              <ul className="tr-people">
                {marks.map((b) => (
                  <li key={b.id}>
                    <button type="button" className="tr-person" onClick={() => router.push(`/brand/${b.id}`)}>
                      <span className="tr-person__ava tr-person__ava--brand">
                        {b.logoUrl ? (
                          <OptimizedImage
                            src={optimizedImageUrl(b.logoUrl, { width: 128, height: 128, fit: "cover" })}
                            alt=""
                            width={48}
                            height={48}
                          />
                        ) : (
                          <span className="tr-person__fallback">{(b.name || "?").charAt(0).toUpperCase()}</span>
                        )}
                      </span>
                      <span className="tr-person__id">
                        <b>
                          {b.name}
                          {b.verified ? (
                            <span className="tr-verified" aria-label="Verified">
                              <BadgeCheck size={10} strokeWidth={3} aria-hidden="true" />
                            </span>
                          ) : null}
                        </b>
                        <span>{formatCount(Number(b.followers) || 0)} followers</span>
                      </span>
                      <ArrowRight aria-hidden="true" className="tr-person__go" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
