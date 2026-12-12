import type { Metadata } from "next";

import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, Eye, Heart, Package, Play, ShoppingBag } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { BEST_QUERIES, bestQueryIntro, formatCategoryLabel, parseBestSlug } from "@/lib/bestQueries";
import { formatCount, formatPrice } from "@/utils/format";
import { OptimizedImage } from "@/lib/ui/OptimizedImage";
import { BackAnchor } from "@/components/navigation/BackAnchor";
import { LoadError } from "@/components/states/LoadError";
import { Avatar } from "@/lib/ui/Avatar";
import "./best.css";

function parsePrice(value: unknown): number | null {
  if (value == null) return null;
  const n = parseFloat(String(value).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const parsed = parseBestSlug(slug);
  if (!parsed || !(BEST_QUERIES as readonly string[]).includes(slug)) return { title: "Not found" };
  const label = formatCategoryLabel(parsed.category);
  const priceLabel = `₹${parsed.price.toLocaleString("en-IN")}`;
  const title = `${label} under ${priceLabel} - Authentic Video Reviews`;
  const brandedTitle = `${title} | Getnayi`;
  const description = bestQueryIntro(label, priceLabel).slice(0, 155);
  const slugCategory = parsed.category;
  return {
    title,
    description,
    keywords: [
      `best ${slugCategory}`,
      `${slugCategory} under ${priceLabel}`,
      `affordable ${slugCategory}`,
      `Indian ${slugCategory} brands`,
      `product recommendations`,
      `creator reviews`,
      `authentic product demos`,
      `Getnayi ${slugCategory}`,
    ],
    alternates: { canonical: `/best/${slug}` },
    openGraph: {
      title: brandedTitle,
      description,
      type: "website",
      url: `/best/${slug}`,
      siteName: "Getnayi",
      locale: "en_IN",
    },
    twitter: { card: "summary_large_image", title: brandedTitle, description },
  };
}

type VideoCard = {
  id: string;
  title: string;
  thumbnailUrl: string | null;
  viewCount: number;
  likeCount: number;
  creator: { id: string; username: string; displayName: string | null; image: string | null } | null;
};

type ProductCard = {
  id: string;
  title: string;
  price: string | null;
  imageUrl: string | null;
  videoId: string | null;
};

export default async function BestPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const parsed = parseBestSlug(slug);
  if (!parsed || !(BEST_QUERIES as readonly string[]).includes(slug)) notFound();

  const categoryLabel = formatCategoryLabel(parsed.category);
  const lowerLabel = categoryLabel.toLowerCase();
  const priceLabel = `₹${parsed.price.toLocaleString("en-IN")}`;
  const priceNum = parsed.price;
  const categoryTerm = parsed.category.replace(/-/g, " ");
  const intro = bestQueryIntro(categoryLabel, priceLabel);

  const supabase = await createClient();

  let videos: VideoCard[] = [];
  let products: ProductCard[] = [];
  let loadError = false;

  try {
    const { data, error } = await supabase.rpc("search_all", {
      p_query: categoryTerm,
      p_type: "all",
      p_limit: 20,
    } as never);
    if (error) {
      loadError = true;
      console.error("[best] search_all RPC failed:", error.message);
    } else if (data) {
      const raw = data as { videos?: unknown[]; products?: unknown[] };
      const rawVideos = (raw.videos ?? []) as Array<Record<string, unknown>>;
      videos = rawVideos.slice(0, 12).map((v) => {
        const c = (v.creator ?? {}) as Record<string, unknown>;
        return {
          id: String(v.id ?? ""),
          title: String(v.title ?? ""),
          thumbnailUrl: typeof v.thumbnailUrl === "string" ? v.thumbnailUrl : null,
          viewCount: Number(v.viewCount ?? 0),
          likeCount: Number(v.likeCount ?? 0),
          creator: c.id
            ? {
                id: String(c.id),
                username: String(c.username ?? ""),
                displayName: typeof c.name === "string" ? c.name : (typeof c.displayName === "string" ? c.displayName : null),
                image: typeof c.image === "string" ? c.image : null,
              }
            : null,
        };
      });

      const rawProducts = (raw.products ?? []) as Array<Record<string, unknown>>;
      products = rawProducts
        .filter((p) => {
          const n = parsePrice(p.price);
          return n != null && n < priceNum;
        })
        .slice(0, 12)
        .map((p) => ({
          id: String(p.id ?? ""),
          title: String(p.title ?? ""),
          price: typeof p.price === "string" ? p.price : p.price != null ? String(p.price) : null,
          imageUrl: typeof p.imageUrl === "string" ? p.imageUrl : null,
          videoId: typeof p.videoId === "string" ? p.videoId : (p.video as { id?: string } | undefined)?.id ?? null,
        }));
    }
  } catch (err) {
    loadError = true;
    console.error("search_all RPC failed:", (err as Error)?.message);
  }

  return (
    <div className="bs-root">
      <header className="bs-topbar">
        <BackAnchor href="/discover" label="Back" className="bs-backbtn">
          <ChevronLeft size={22} strokeWidth={2} />
        </BackAnchor>
        <span className="bs-topbar-title">Best {lowerLabel} under {priceLabel}</span>
      </header>
      <div className="bs-shell">
        <div className="bs-head">
          <span className="bs-kick">Best of</span>
          <h1 className="bs-h1">Best {lowerLabel} under {priceLabel}  -  real videos</h1>
          <p className="bs-dek">{intro}</p>
          {!loadError && (
            <p className="bs-by">
              <b>{videos.length}</b> video{videos.length !== 1 ? "s" : ""} · <b>{products.length}</b> product{products.length !== 1 ? "s" : ""} · Updated from real creator posts
            </p>
          )}
        </div>

        {loadError && (
          <LoadError
            title="Couldn't load results"
            description="Something went wrong while fetching videos for this page. Check your connection and try again."
            compact
          />
        )}

        {videos.length > 0 && (
          <section className="bs-sec">
            <h2 className="bs-sec-head">Videos  -  {categoryLabel} under {priceLabel}</h2>
            <ol className="bs-list">
              {videos.map((v, i) => (
                <li key={v.id}>
                  <Link href={`/video/${v.id}`} className="bs-item">
                    <span className="bs-num bs-n" aria-hidden="true">{i + 1}</span>
                    <span className="bs-body">
                      <span className="bs-img">
                        {v.thumbnailUrl ? (
                          <OptimizedImage src={v.thumbnailUrl} alt="" />
                        ) : (
                          <span className="bs-img-fallback">
                            <Play size={18} strokeWidth={1.5} />
                          </span>
                        )}
                      </span>
                      <span className="bs-id">
                        <span className="bs-title">{v.title}</span>
                        {v.creator && (
                          <span className="bs-brand">
                            <Avatar src={v.creator.image ?? undefined} alt={v.creator.displayName ?? v.creator.username} size={16} />
                            <span className="bs-brand-handle">@{v.creator.username}</span>
                          </span>
                        )}
                        <span className="bs-why">
                          <span className="bs-stat">
                            <Eye size={11} strokeWidth={1.75} /> {formatCount(v.viewCount)}
                          </span>
                          <span className="bs-stat">
                            <Heart size={11} strokeWidth={1.75} /> {formatCount(v.likeCount)}
                          </span>
                        </span>
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        )}

        {products.length > 0 && (
          <section className="bs-sec">
            <h2 className="bs-sec-head">Products under {priceLabel}</h2>
            <p className="bs-sec-hint">Same vibe, kam daam  -  tap to see the video that vouched for it.</p>
            <ol className="bs-list">
              {products.map((p, i) => (
                <li key={p.id}>
                  <Link href={`/product/${p.id}`} className="bs-item">
                    <span className="bs-num bs-n" aria-hidden="true">{i + 1}</span>
                    <span className="bs-body">
                      <span className="bs-img bs-img--prod">
                        {p.imageUrl ? (
                          <OptimizedImage src={p.imageUrl} alt={p.title} />
                        ) : (
                          <span className="bs-img-fallback">
                            <Package size={18} strokeWidth={1.5} />
                          </span>
                        )}
                      </span>
                      <span className="bs-id">
                        <span className="bs-title">{p.title}</span>
                        <span className="bs-why">Seen in video</span>
                        {p.price && <span className="bs-price">{formatPrice(p.price)}</span>}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        )}

        {!loadError && videos.length === 0 && products.length === 0 && (
          <div className="bs-empty">
            <div className="bs-empty-icon">
              <ShoppingBag size={26} strokeWidth={1.5} aria-hidden="true" />
            </div>
            <p className="bs-empty-title">No results yet for {lowerLabel} under {priceLabel}</p>
            <p className="bs-empty-sub">
              We&apos;re still collecting creator videos for this budget. Try a broader search or check back  -  new dupes land as soon as a creator posts them.
            </p>
            <Link href="/discover" className="bs-cta">
              Explore discover
            </Link>
          </div>
        )}

        <div className="bs-how">
          <p className="bs-how-title">How we pick “best” under {priceLabel}</p>
          <p className="bs-how-text">
            No paid ranking. We pull PUBLISHED videos that mention “{lowerLabel}” and linked products that actually cost under {priceLabel}. Prices are creator-reported and may have changed at the store  -  check the “Price as shown” note on the product page. Questions? Tag us in a video and we’ll surface it.
          </p>
        </div>
      </div>
    </div>
  );
}