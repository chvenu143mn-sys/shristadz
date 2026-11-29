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
import "@/features/static/static.css";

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
    <div className="stc-root">
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <BackAnchor href="/discover" label="Back" className="stc-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </BackAnchor>
          <span className="stc-topbar-title">Best {lowerLabel} under {priceLabel}</span>
        </div>
      </header>
      <div className="stc-shell">
        <div className="stc-pagePad">
          <h1 className="stc-h1">Best {lowerLabel} under {priceLabel}  -  real videos</h1>
          <p className="stc-lead">{intro}</p>
          {!loadError && (
            <p className="stc-meta">
              {videos.length} video{videos.length !== 1 ? "s" : ""} · {products.length} product{products.length !== 1 ? "s" : ""} · Updated from real creator posts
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
          <section className="stc-section">
            <h2 className="stc-sectionHead">Videos  -  {categoryLabel} under {priceLabel}</h2>
            <div className="stc-videoGrid">
              {videos.map((v) => (
                <Link key={v.id} href={`/video/${v.id}`} className="stc-videoCard">
                  {v.thumbnailUrl ? (
                    <OptimizedImage src={v.thumbnailUrl} alt="" className="stc-videoImg" />
                  ) : (
                    <div className="stc-videoFallback">
                      <Play size={20} strokeWidth={1.5} />
                    </div>
                  )}
                  <div className="stc-scrim" />
                  <div className="stc-videoMeta">
                    <p className="stc-videoTitle">{v.title}</p>
                    <div className="stc-videoStats">
                      <span className="stc-videoStat">
                        <Eye size={11} strokeWidth={1.75} /> {formatCount(v.viewCount)}
                      </span>
                      <span className="stc-videoStat">
                        <Heart size={11} strokeWidth={1.75} /> {formatCount(v.likeCount)}
                      </span>
                    </div>
                    {v.creator && (
                      <div className="stc-creatorRow">
                        <Avatar src={v.creator.image ?? undefined} alt={v.creator.displayName ?? v.creator.username} size={16} />
                        <span className="stc-creatorName">@{v.creator.username}</span>
                      </div>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {products.length > 0 && (
          <section className="stc-section">
            <h2 className="stc-sectionHead">Products under {priceLabel}</h2>
            <p className="stc-sectionHint">Same vibe, kam daam  -  tap to see the video that vouched for it.</p>
            <div className="stc-productGrid">
              {products.map((p) => (
                <Link key={p.id} href={`/product/${p.id}`} className="stc-productCard">
                  <div className="stc-productImgWrap">
                    {p.imageUrl ? (
                      <OptimizedImage src={p.imageUrl} alt={p.title} />
                    ) : (
                      <div className="stc-videoFallback">
                        <Package size={20} strokeWidth={1.5} />
                      </div>
                    )}
                  </div>
                  <div className="stc-productMeta">
                    <p className="stc-productTitle">{p.title}</p>
                    {p.price && <p className="stc-productPrice">{formatPrice(p.price)}</p>}
                    <p className="stc-productSub">Seen in video</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {!loadError && videos.length === 0 && products.length === 0 && (
          <div className="stc-empty">
            <ShoppingBag size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
            <p className="stc-emptyTitle">No results yet for {lowerLabel} under {priceLabel}</p>
          <p className="stc-emptySub">
            We&apos;re still collecting creator videos for this budget. Try a broader search or check back  -  new dupes land as soon as a creator posts them.
          </p>
          <Link href="/discover" className="stc-btn" style={{ marginTop: 16 }}>
            Explore discover
          </Link>
        </div>
        )}

        <div className="stc-howBox">
          <p className="stc-howTitle">How we pick “best” under {priceLabel}</p>
          <p className="stc-howText">
            No paid ranking. We pull PUBLISHED videos that mention “{lowerLabel}” and linked products that actually cost under {priceLabel}. Prices are creator-reported and may have changed at the store  -  check the “Price as shown” note on the product page. Questions? Tag us in a video and we’ll surface it.
          </p>
        </div>
      </div>
    </div>
  );
}