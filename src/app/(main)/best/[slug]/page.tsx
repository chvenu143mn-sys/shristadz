import type { Metadata } from "next";

import { notFound } from "next/navigation";
import Link from "next/link";
import { Package, Play, Eye, Heart, ChevronLeft, Compass, Upload, Search, Bell, User, Bookmark, GitCompare, Video } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { BEST_QUERIES, bestQueryIntro, formatCategoryLabel, parseBestSlug } from "@/lib/bestQueries";
import { formatCount, formatPrice } from "@/utils/format";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { Avatar } from "@/components/ui/Avatar";
import "@/features/static/static.css";

export const revalidate = 3600;

export function generateStaticParams() {
  return BEST_QUERIES.map((slug) => ({ slug }));
}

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
  const title = `Best ${label.toLowerCase()} under ${priceLabel} — real videos | Getnayi`;
  const description = bestQueryIntro(label, priceLabel).slice(0, 160);
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      url: `/best/${slug}`,
      siteName: "Getnayi",
    },
    twitter: { card: "summary_large_image", title, description },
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

  try {
    const { data, error } = await supabase.rpc("search_all", {
      p_query: categoryTerm,
      p_type: "all",
      p_limit: 20,
    } as never);
    if (!error && data) {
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
  } catch {
    // fall through to direct queries
  }

  if (videos.length === 0) {
    try {
      const { data } = await supabase
        .from("Video")
        .select("id, title, thumbnailUrl, viewCount, likeCount, creatorId, User!inner(id, username, name, image)")
        .eq("status", "PUBLISHED")
        .ilike("title", `%${categoryTerm}%`)
        .limit(12);
      if (data) {
        videos = (data as unknown as Array<Record<string, unknown>>).map((v) => {
          const u = (v.User ?? {}) as Record<string, unknown>;
          return {
            id: String(v.id),
            title: String(v.title ?? ""),
            thumbnailUrl: typeof v.thumbnailUrl === "string" ? v.thumbnailUrl : null,
            viewCount: Number(v.viewCount ?? 0),
            likeCount: Number(v.likeCount ?? 0),
            creator: u.id
              ? { id: String(u.id), username: String(u.username ?? ""), displayName: typeof u.name === "string" ? u.name : null, image: typeof u.image === "string" ? u.image : null }
              : null,
          };
        });
      }
    } catch {}
  }

  if (products.length === 0) {
    try {
      const { data } = await supabase
        .from("ProductLink")
        .select("id, title, price, imageUrl, videoId, Video!inner(status)")
        .eq("Video.status", "PUBLISHED")
        .ilike("title", `%${categoryTerm}%`)
        .limit(24);
      if (data) {
        const rows = data as unknown as Array<Record<string, unknown>>;
        products = rows
          .filter((p) => {
            const n = parsePrice(p.price);
            return n != null && n < priceNum;
          })
          .slice(0, 12)
          .map((p) => ({
            id: String(p.id),
            title: String(p.title ?? ""),
            price: typeof p.price === "string" ? p.price : p.price != null ? String(p.price) : null,
            imageUrl: typeof p.imageUrl === "string" ? p.imageUrl : null,
            videoId: typeof p.videoId === "string" ? p.videoId : null,
          }));
      }
    } catch {}
  }

  if (products.length === 0 && videos.length === 0) {
    try {
      const { data } = await supabase
        .from("ProductLink")
        .select("id, title, price, imageUrl, videoId, Video!inner(status)")
        .eq("Video.status", "PUBLISHED")
        .not("price", "is", null)
        .limit(30);
      if (data) {
        const rows = data as unknown as Array<Record<string, unknown>>;
        products = rows
          .filter((p) => {
            const n = parsePrice(p.price);
            return n != null && n < priceNum && String(p.title ?? "").toLowerCase().includes(lowerLabel.split(" ")[0] ?? "");
          })
          .slice(0, 8)
          .map((p) => ({
            id: String(p.id),
            title: String(p.title ?? ""),
            price: typeof p.price === "string" ? p.price : p.price != null ? String(p.price) : null,
            imageUrl: typeof p.imageUrl === "string" ? p.imageUrl : null,
            videoId: typeof p.videoId === "string" ? p.videoId : null,
          }));
      }
    } catch {}
  }

  return (
    <div className="stc-root">
      <header className="stc-topbar">
        <div className="stc-topbar-left">
          <Link href="/discover" aria-label="Back" className="stc-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </Link>
          <span className="stc-topbar-title">Best {lowerLabel} under {priceLabel}</span>
        </div>
      </header>
      <div className="stc-shell">
        <div className="stc-pagePad">
          <h1 className="stc-h1">Best {lowerLabel} under {priceLabel} — real videos</h1>
          <p className="stc-lead">{intro}</p>
          <p className="stc-meta">
            {videos.length} video{videos.length !== 1 ? "s" : ""} · {products.length} product{products.length !== 1 ? "s" : ""} · Updated from real creator posts
          </p>
        </div>

        {videos.length > 0 && (
          <section className="stc-section">
            <h2 className="stc-sectionHead">Videos — {categoryLabel} under {priceLabel}</h2>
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
            <p className="stc-sectionHint">Same vibe, kam daam — tap to see the video that vouched for it.</p>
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

        {videos.length === 0 && products.length === 0 && (
          <div className="stc-empty">
            <div style={{width:60,height:60,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><Search size={27} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
            <p className="stc-emptyTitle">No results yet for {lowerLabel} under {priceLabel}</p>
            <p className="stc-emptySub">
              We’re still collecting creator videos for this budget. Try a broader search or check back — new dupes land as soon as a creator posts them.
            </p>
            <Link href="/discover" className="stc-btn" style={{ marginTop: 16 }}>
              Explore discover
            </Link>
          </div>
        )}

        <div className="stc-howBox">
          <p className="stc-howTitle">How we pick “best” under {priceLabel}</p>
          <p className="stc-howText">
            No paid ranking. We pull PUBLISHED videos that mention “{lowerLabel}” and linked products that actually cost under {priceLabel}. Prices are creator-reported and may have changed at the store — check the “Price as shown” note on the product page. Questions? Tag us in a video and we’ll surface it.
          </p>
        </div>
      </div>
    </div>
  );
}