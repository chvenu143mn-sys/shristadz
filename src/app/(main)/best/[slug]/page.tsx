import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Package, Play, Eye, Heart } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { BEST_QUERIES, bestQueryIntro, formatCategoryLabel, parseBestSlug } from "@/lib/bestQueries";
import { formatCount, formatPrice } from "@/utils/format";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { Avatar } from "@/components/ui/Avatar";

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
  if (!parsed) return { title: "Not found" };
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
  if (!parsed) notFound();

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

  // Fallback: if still no products but we have videos with products, try broader product query under price without title filter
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
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <div className="px-4 pt-6">
        <h1 className="text-title font-bold leading-tight text-ink md:text-headline">
          Best {lowerLabel} under {priceLabel} — real videos
        </h1>
        <p className="mt-3 text-body leading-relaxed text-ink-2">{intro}</p>
        <p className="mt-2 text-caption text-ink-3">
          {videos.length} video{videos.length !== 1 ? "s" : ""} · {products.length} product{products.length !== 1 ? "s" : ""} · Updated from real creator posts
        </p>
      </div>

      {videos.length > 0 && (
        <section className="mt-6 px-4">
          <h2 className="text-label font-semibold text-ink-2">Videos — {categoryLabel} under {priceLabel}</h2>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {videos.map((v) => (
              <Link
                key={v.id}
                href={`/video/${v.id}`}
                className="group relative overflow-hidden rounded-rmd bg-surface-2"
              >
                <div className="aspect-[9/14] w-full overflow-hidden bg-surface-2">
                  {v.thumbnailUrl ? (
                    <OptimizedImage src={v.thumbnailUrl} alt="" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-ink-3">
                      <Play size={20} strokeWidth={1.5} />
                    </div>
                  )}
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-2">
                  <p className="line-clamp-2 text-micro font-medium leading-tight text-white">{v.title}</p>
                  <div className="mt-1 flex items-center gap-2 text-micro tabular-nums text-white/70">
                    <span className="flex items-center gap-1">
                      <Eye size={11} strokeWidth={1.75} /> {formatCount(v.viewCount)}
                    </span>
                    <span className="flex items-center gap-1">
                      <Heart size={11} strokeWidth={1.75} /> {formatCount(v.likeCount)}
                    </span>
                  </div>
                  {v.creator && (
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <Avatar src={v.creator.image ?? undefined} alt={v.creator.displayName ?? v.creator.username} size={16} />
                      <span className="truncate text-micro text-white/80">@{v.creator.username}</span>
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {products.length > 0 && (
        <section className="mt-8 px-4">
          <h2 className="text-label font-semibold text-ink-2">Products under {priceLabel}</h2>
          <p className="mt-1 text-caption text-ink-3">Same vibe, kam daam — tap to see the video that vouched for it.</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {products.map((p) => (
              <Link
                key={p.id}
                href={`/product/${p.id}`}
                className="overflow-hidden rounded-rmd border border-line bg-surface transition-colors hover:bg-surface-2"
              >
                <div className="aspect-square w-full bg-surface-2">
                  {p.imageUrl ? (
                    <OptimizedImage src={p.imageUrl} alt={p.title} />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-ink-3">
                      <Package size={20} strokeWidth={1.5} />
                    </div>
                  )}
                </div>
                <div className="p-2.5">
                  <p className="line-clamp-2 text-micro font-medium leading-snug text-ink">{p.title}</p>
                  {p.price && <p className="mt-1 text-micro font-semibold tabular-nums text-ink-2">{formatPrice(p.price)}</p>}
                  <p className="mt-0.5 text-micro text-ink-3">Seen in video</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {videos.length === 0 && products.length === 0 && (
        <div className="mx-4 mt-6 rounded-rmd border border-line bg-surface p-6 text-center">
          <p className="text-body font-semibold text-ink">No results yet for {lowerLabel} under {priceLabel}</p>
          <p className="mt-1 text-caption leading-relaxed text-ink-3">
            We’re still collecting creator videos for this budget. Try a broader search or check back — new dupes land as soon as a creator posts them.
          </p>
          <Link href="/discover" className="mt-4 inline-flex h-9 items-center rounded-full bg-ink px-4 text-caption font-semibold text-bg">
            Explore discover
          </Link>
        </div>
      )}

      <div className="mx-4 mt-8 rounded-rmd bg-surface-2 p-4">
        <p className="text-micro font-semibold text-ink-2">How we pick “best” under {priceLabel}</p>
        <p className="mt-1.5 text-caption leading-relaxed text-ink-3">
          No paid ranking. We pull PUBLISHED videos that mention “{lowerLabel}” and linked products that actually cost under {priceLabel}. Prices are creator-reported and may have changed at the store — check the “Price as shown” note on the product page. Questions? Tag us in a video and we’ll surface it.
        </p>
      </div>
    </main>
  );
}
