"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BadgeCheck, Compass, RefreshCw, Search, TriangleAlert, X } from "lucide-react";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
import { optimizedImageUrl } from "@/lib/image";
import { formatCount, formatPrice } from "@/utils/format";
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

export function DiscoverNext({ videos, newest, products, creators, categories, loadError, canUpload }: DiscoverNextProps) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const ranked = (videos || []).slice(0, 6);
  const shelf = (products || []).slice(0, 8);
  const people = (creators || []).slice(0, 6);
  const tonight = (newest || []).slice(0, 5);
  const onSearch = () => {
    if (q.trim()) router.push(`/search/results?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <div className="dc-root" role="main">
      <section className="dc-hero">
        <h1 className="dc-display dc-hero__h">
          Everything
          <br />
          worth <em>wanting</em>
        </h1>
        <p className="dc-lead dc-hero__p">Real people, real receipts. The products the internet actually kept.</p>

        <form
          className="dc-search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            onSearch();
          }}
        >
          <Search size={18} strokeWidth={2} aria-hidden="true" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search products, creators, tags"
            aria-label="Search"
            enterKeyHint="search"
          />
          {q.length > 0 ? (
            <button type="button" onClick={() => setQ("")} className="dc-search__x" aria-label="Clear search">
              <X size={16} strokeWidth={2} />
            </button>
          ) : null}
        </form>
      </section>

      {categories?.length > 0 && (
        <div className="dc-chips" role="list" aria-label="Categories">
          {categories.slice(0, 8).map((c) => (
            <button key={c.id} type="button" role="listitem" className="dc-chip" onClick={() => router.push(`/category/${c.id}`)}>
              {c.label}
            </button>
          ))}
        </div>
      )}

      {ranked.length > 0 && (
        <section className="dc-section">
          <div className="dc-head">
            <h2>Trending now</h2>
            <button type="button" className="dc-more" onClick={() => router.push("/trending")}>
              See all
            </button>
          </div>
          <ol className="dc-rank">
            {ranked.map((v, i) => (
              <li key={v.id}>
                <button type="button" className="dc-rank__row" onClick={() => router.push(`/feed?v=${v.id}`)}>
                  <span className="dc-num dc-rank__n">{String(i + 1).padStart(2, "0")}</span>
                  <span className="dc-rank__tag">{v.caption || v.product?.title || "Untitled"}</span>
                  <span className="dc-rank__meta">{formatCount(v.likes)} likes</span>
                  <ArrowRight aria-hidden="true" className="dc-rank__go" />
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      {shelf.length > 0 && (
        <section className="dc-section">
          <div className="dc-head">
            <h2>Shop the scroll</h2>
            <span className="dc-eyebrow">{shelf.length} picks</span>
          </div>
          <div className="dc-rail">
            {shelf.map((p) => (
              <button key={p.id} type="button" className="dc-card" onClick={() => router.push(`/product/${p.id}`)}>
                <span className="dc-card__img">
                  {p.imageUrl ? (
                    <OptimizedImage
                      src={optimizedImageUrl(p.imageUrl, { width: 320, height: 400, fit: "cover" })}
                      alt=""
                      width={320}
                      height={400}
                    />
                  ) : null}
                  <span className="dc-tag dc-card__tag">{formatPrice(p.price)}</span>
                </span>
                {p.brand ? <span className="dc-card__brand">{p.brand}</span> : null}
                <span className="dc-card__name">{p.title}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {people.length > 0 && (
        <section className="dc-section">
          <div className="dc-head">
            <h2>On the rise</h2>
            <button type="button" className="dc-more" onClick={() => router.push("/search?tab=creators")}>
              See all
            </button>
          </div>
          <ul className="dc-people">
            {people.map((c) => (
              <li key={c.id}>
                <button type="button" className="dc-person" onClick={() => router.push(`/creator/${c.id}`)}>
                  <span className="dc-person__ava">
                    {c.avatarUrl ? (
                      <OptimizedImage
                        src={optimizedImageUrl(c.avatarUrl, { width: 128, height: 128, fit: "cover" })}
                        alt=""
                        width={64}
                        height={64}
                      />
                    ) : (
                      <span className="dc-person__fallback">{(c.displayName || c.username || "?").charAt(0).toUpperCase()}</span>
                    )}
                  </span>
                  <span className="dc-person__id">
                    <b>
                      @{c.username}
                      {c.verified ? (
                        <span className="dc-verified" aria-label="Verified">
                          <BadgeCheck size={10} strokeWidth={3} aria-hidden="true" />
                        </span>
                      ) : null}
                    </b>
                    <span>
                      {formatCount(Number(c.followers) || 0)} followers
                      {c.bio ? ` · ${c.bio}` : ""}
                    </span>
                  </span>
                  <span className="dc-person__arrow" aria-hidden="true">
                    <ArrowRight size={16} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tonight.length > 0 && (
        <section className="dc-section">
          <div className="dc-head">
            <h2>Tonight&apos;s shelf</h2>
            <button type="button" className="dc-more" onClick={() => router.push("/categories")}>
              See all
            </button>
          </div>
          <ul className="dc-tonight">
            {tonight.map((v, i) => (
              <li key={v.id}>
                <button type="button" className="dc-tn" onClick={() => router.push(`/feed?v=${v.id}`)}>
                  <span className="dc-tn__img">
                    {v.posterUrl ? (
                      <OptimizedImage
                        src={optimizedImageUrl(v.posterUrl, { width: 160, height: 90, fit: "cover" })}
                        alt=""
                        width={66}
                        height={37}
                      />
                    ) : null}
                  </span>
                  <span className="dc-tn__id">
                    <b>{v.caption || v.product?.title || "Untitled"}</b>
                    <span>
                      @{v.creator?.username} · {formatCount(v.likes)} likes
                    </span>
                  </span>
                  <span className="dc-num dc-tn__n">{i + 1}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {loadError && (!videos || videos.length === 0) && (
        <div className="dc-empty">
          <TriangleAlert size={40} strokeWidth={1.5} aria-hidden="true" />
          <p className="dc-empty__t">Something went wrong</p>
          <p className="dc-empty__s">Discover couldn&apos;t load. Check your connection and try again.</p>
          <button type="button" onClick={() => router.refresh()} className="dc-empty__cta">
            <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {!loadError && (!videos || videos.length === 0) && (
        <div className="dc-empty">
          <Compass size={40} strokeWidth={1.5} aria-hidden="true" />
          <p className="dc-empty__t">Discover is empty</p>
          <p className="dc-empty__s">{canUpload ? "Upload a video to see it here." : "New product reviews appear here."}</p>
        </div>
      )}
    </div>
  );
}
