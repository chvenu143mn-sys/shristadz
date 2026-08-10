"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Flame, TrendingUp, Check } from "lucide-react";
import { trendingSearches } from "@/lib/constants";
import type { Brand, Creator, Product, VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/utils/cn";
import { apiBrandCard, apiCreatorCard, apiProduct, apiVideo } from "@/features/feed/mappers";

export default function TrendingPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [following, setFollowing] = useState<Record<string, boolean>>({});
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [creators, setCreators] = useState<Creator[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [productVideos, setProductVideos] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/trending")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled || !json) return;
        setVideos((json.videos ?? []).map(apiVideo));
        setCreators((json.topCreators ?? []).map(apiCreatorCard));
        setBrands((json.topBrands ?? []).map(apiBrandCard));
        setProducts((json.products ?? []).map((p: any) => apiProduct(p, p.creator)));
        setProductVideos(
          Object.fromEntries(
            (json.products ?? [])
              .filter((p: any) => p.video?.id)
              .map((p: any) => [p.id, p.video.id])
          )
        );
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleFollow = (id: string, name: string) => {
    setFollowing((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      toast(next[id] ? `Following ${name}` : `Unfollowed ${name}`);
      return next;
    });
  };

  const openVideo = (id: string) => router.push(`/video/${id}`);

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-30 border-b border-line bg-bg"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="px-4 pb-3 pt-4">
          <div className="flex items-center gap-2">
            <Flame size={22} strokeWidth={1.75} className="text-ink-3" aria-hidden />
            <h1 className="text-display tracking-tight">Trending</h1>
          </div>
        </div>
      </header>

      {loading ? (
        <div className="flex items-center justify-center py-24 text-caption text-ink-3">
          Loading…
        </div>
      ) : (
        <div className="space-y-8 pt-2">
          <section aria-label="Trending searches">
            <div className="no-scrollbar -mx-0 flex gap-2 overflow-x-auto px-4">
              {trendingSearches.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => router.push(`/search/results?q=${encodeURIComponent(term)}`)}
                  className="shrink-0 rounded-full bg-surface-2 px-4 py-2 text-caption font-medium text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink active:scale-95"
                >
                  {term}
                </button>
              ))}
            </div>
          </section>

          <section aria-label="Trending now">
            <h2 className="mb-3 px-4 text-headline">Trending now</h2>
            <div className="grid grid-cols-2 gap-1.5 px-4">
              {videos.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => openVideo(v.id)}
                  className="group relative aspect-[9/14] overflow-hidden rounded-rmd bg-surface-2 text-left"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={v.posterUrl}
                    alt=""
                    className="h-full w-full object-cover transition-transform duration-state ease-calm group-active:scale-[0.98]"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-2">
                    <div className="flex items-center gap-1.5">
                      <Avatar src={v.creator.avatarUrl} alt={v.creator.displayName} size={18} />
                      <span className="truncate text-micro text-ink-2">{v.creator.username}</span>
                    </div>
                    <p className="mt-1 line-clamp-1 text-micro text-ink">
                      {v.product.title} · ₹{v.product.price}
                    </p>
                    <p className="mt-0.5 text-micro tabular-nums text-ink-3">
                      {formatCount(v.likes)} likes
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section aria-label="Trending creators">
            <div className="mb-3 flex items-center gap-1.5 px-4">
              <TrendingUp size={16} strokeWidth={1.75} className="text-ink-3" aria-hidden />
              <h2 className="text-headline">Trending creators</h2>
            </div>
            <div className="no-scrollbar flex gap-4 overflow-x-auto px-4">
              {creators.map((c) => {
                const isFollowing = !!following[c.id];
                return (
                  <div
                    key={c.id}
                    className="w-[136px] shrink-0 rounded-rmd border border-line bg-surface p-3 text-center"
                  >
                    <button
                      type="button"
                      onClick={() => router.push(`/creator/${c.id}`)}
                      className="w-full"
                    >
                      <Avatar src={c.avatarUrl} alt={c.displayName} size={56} className="mx-auto" />
                      <div className="mt-2 flex items-center justify-center gap-1">
                        <span className="truncate text-caption font-semibold">{c.displayName}</span>
                        {c.verified && <VerifiedBadge size={12} />}
                      </div>
                      <span className="text-micro text-ink-3"><span className="tabular-nums">{c.followers}</span> followers</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFollow(c.id, c.displayName)}
                      aria-pressed={isFollowing}
                      className={cn(
                        "mt-2.5 flex w-full items-center justify-center gap-1 rounded-full py-1.5 text-micro font-semibold transition-colors duration-state ease-calm active:scale-95",
                        isFollowing
                          ? "border border-line bg-transparent text-ink-2"
                          : "bg-ink text-bg"
                      )}
                    >
                      {isFollowing && <Check size={12} strokeWidth={2} />}
                      {isFollowing ? "Following" : "Follow"}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <section aria-label="Trending brands">
            <h2 className="mb-3 px-4 text-headline">Trending brands</h2>
            <div className="no-scrollbar flex gap-4 overflow-x-auto px-4">
              {brands.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => router.push(`/brand/${b.id}`)}
                  className="flex w-[136px] shrink-0 flex-col items-center rounded-rmd border border-line bg-surface p-3 text-center transition-colors duration-state ease-calm hover:border-line-strong active:scale-[0.98]"
                >
                  <Avatar src={b.logoUrl} alt={b.name} size={56} className="mx-auto" />
                  <div className="mt-2 flex items-center justify-center gap-1">
                    <span className="truncate text-caption font-semibold">{b.name}</span>
                    {b.verified && <VerifiedBadge size={12} />}
                  </div>
                  <span className="text-micro text-ink-3"><span className="tabular-nums">{b.followers}</span> followers</span>
                </button>
              ))}
            </div>
          </section>

          <section aria-label="Trending products">
            <h2 className="mb-3 px-4 text-headline">Trending products</h2>
            <div className="no-scrollbar flex gap-3 overflow-x-auto px-4">
              {products.map((p) => {
                const videoId = productVideos[p.id];
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => videoId && openVideo(videoId)}
                    disabled={!videoId}
                    className="w-[140px] shrink-0 overflow-hidden rounded-rmd border border-line bg-surface text-left transition-colors duration-state ease-calm hover:border-line-strong active:scale-[0.98] disabled:opacity-50"
                  >
                    <span className="block aspect-square w-full overflow-hidden bg-surface-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.imageUrl}
                        alt=""
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    </span>
                    <span className="block p-2.5">
                      <span className="block truncate text-caption font-semibold text-ink">
                        {p.title}
                      </span>
                      <span className="mt-0.5 block text-micro text-ink-3">{p.brand}</span>
                      <span className="mt-1.5 block text-body font-bold tabular-nums text-ink">
                        ₹{p.price}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
