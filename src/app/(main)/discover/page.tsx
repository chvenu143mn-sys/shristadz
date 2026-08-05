"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, TrendingUp, X, Check, Flame, SlidersHorizontal } from "lucide-react";
import { trendingSearches } from "@/lib/constants";
import type { Brand, Category, Creator, Product, VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/utils/cn";
import { apiBrandCard, apiCategory, apiCreatorCard, apiProduct, apiVideo } from "@/features/feed/mappers";

const recent = ["linen tee", "anc earbuds", "misen knife", "edc light"];

export default function DiscoverPage() {
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [following, setFollowing] = useState<Record<string, boolean>>({});
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [creators, setCreators] = useState<Creator[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [productResults, setProductResults] = useState<Product[]>([]);
  const [productVideos, setProductVideos] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const { toast } = useToast();

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/trending").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/categories").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([trending, catsJson]) => {
        if (cancelled) return;
        setVideos((trending?.videos ?? []).map(apiVideo));
        setCreators((trending?.topCreators ?? []).map(apiCreatorCard));
        setBrands((trending?.topBrands ?? []).map(apiBrandCard));
        setCats((catsJson?.categories ?? []).map(apiCategory));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!query) {
      setProductResults([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/products?q=${encodeURIComponent(query)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled) return;
        setProductResults((json?.products ?? []).map((p: any) => apiProduct(p, p.creator)));
        setProductVideos(
          Object.fromEntries(
            (json?.products ?? [])
              .filter((p: any) => p.video?.id)
              .map((p: any) => [p.id, p.video.id])
          )
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [query]);

  const results = query
    ? videos.filter(
        (v) =>
          v.caption.toLowerCase().includes(query.toLowerCase()) ||
          v.product.title.toLowerCase().includes(query.toLowerCase()) ||
          v.creator.displayName.toLowerCase().includes(query.toLowerCase()) ||
          v.product.brand.toLowerCase().includes(query.toLowerCase())
      )
    : videos;

  const matchedBrands = query ? productResults : [];

  const openVideo = (id: string) => router.push(`/feed?v=${id}`);

  const toggleFollow = (id: string, name: string) => {
    setFollowing((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      toast(next[id] ? `Following ${name}` : `Unfollowed ${name}`);
      return next;
    });
  };

  const handleCategory = (id: string, label: string) => {
    if (activeCategory === id) {
      setActiveCategory(null);
      setQuery("");
    } else {
      setActiveCategory(id);
      setQuery(label);
    }
  };

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-30 bg-bg/85 backdrop-blur-xl"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="px-4 pb-3 pt-4">
          <h1 className="mb-3 text-display tracking-tight">Discover</h1>
          <div className="flex items-center gap-2 rounded-full bg-surface-2 px-3.5">
            <Search size={17} strokeWidth={1.75} className="shrink-0 text-ink-3" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder="Search videos, creators, brands"
              className="flex-1 bg-transparent py-2.5 text-body placeholder:text-ink-3 focus:outline-none"
              aria-label="Search"
            />
            {false && (
              <button
                type="button"
                onClick={() => toast("Filters")}
                aria-label="Filters"
                className="shrink-0 rounded-lg p-1 text-ink-3 transition-colors duration-state ease-calm hover:bg-white/8 hover:text-ink"
              >
                <SlidersHorizontal size={17} strokeWidth={1.75} />
              </button>
            )}
            {query && (
              <button
                type="button"
                onClick={() => { setQuery(""); setActiveCategory(null); }}
                aria-label="Clear search"
                className="shrink-0 text-ink-3 transition-colors duration-state ease-calm hover:text-ink"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            )}
          </div>
        </div>
      </header>

      {loading && !query ? (
        <div className="flex items-center justify-center py-24 text-caption text-ink-3">
          Loading…
        </div>
      ) : query ? (
        <div className="space-y-6 pt-2">
          {matchedBrands.length > 0 && (
            <section className="px-4">
              <h2 className="mb-2 text-caption text-ink-3">Products</h2>
              <div className="space-y-1">
                {matchedBrands.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => openVideo(productVideos[p.id])}
                    className="flex w-full items-center gap-3 rounded-rmd px-1 py-2.5 text-left transition-colors duration-state ease-calm hover:bg-white/5"
                  >
                    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-rsm bg-surface-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.imageUrl} alt="" className="h-full w-full object-cover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-body font-medium text-ink">{p.title}</div>
                      <div className="text-caption text-ink-3">{p.brand} · ₹{p.price}</div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
          <ResultsGrid items={results} onOpen={openVideo} />
        </div>
      ) : (
        <div className="space-y-8 px-4 pt-2">
          {focused && recent.length > 0 && (
            <section>
              <h2 className="mb-2 text-caption text-ink-3">Recent</h2>
              <ul className="space-y-0.5">
                {recent.map((r) => (
                  <li key={r}>
                    <button
                      type="button"
                      onClick={() => setQuery(r)}
                      className="flex w-full items-center gap-3 rounded-rmd py-2.5 text-left text-body text-ink-2 transition-colors duration-state ease-calm hover:bg-white/5"
                    >
                      <Search size={15} strokeWidth={1.75} className="shrink-0 text-ink-3" />
                      {r}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!focused && (
            <section>
              <div className="mb-3 flex items-center gap-1.5">
                <Flame size={16} strokeWidth={1.75} className="text-ink-3" />
                <h2 className="text-headline">Trending searches</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {trendingSearches.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setQuery(s)}
                    className="rounded-full bg-surface-2 px-4 py-2 text-caption font-medium text-ink-2 transition-colors duration-state ease-calm hover:bg-white/12 hover:text-ink"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </section>
          )}

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-headline">Trending Categories</h2>
              <button
                type="button"
                onClick={() => toast("All categories")}
                className="text-caption font-semibold text-accent"
              >
                See all
              </button>
            </div>
            <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
              {cats.map((c) => {
                const catVideo = videos.find((v) => v.category === c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleCategory(c.id, c.label)}
                    className="group relative h-24 w-40 shrink-0 overflow-hidden rounded-rmd border border-line bg-surface-2 text-left transition-transform duration-state ease-calm active:scale-95"
                  >
                    {catVideo && (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={catVideo.posterUrl}
                          alt=""
                          className="absolute inset-0 h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                      </>
                    )}
                    <span className="absolute bottom-2 left-3 text-label font-semibold text-white">
                      {c.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section>
            <div className="mb-3 flex items-center gap-1.5">
              <TrendingUp size={16} strokeWidth={1.75} className="text-ink-3" />
              <h2 className="text-headline">Creators to follow</h2>
            </div>
            <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4">
              {creators.map((c) => {
                const isFollowing = !!following[c.id];
                return (
                  <div
                    key={c.id}
                    className="w-[136px] shrink-0 rounded-rmd border border-line bg-surface p-3 text-center"
                  >
                    <button type="button" onClick={() => router.push(`/creator/${c.id}`)} className="w-full">
                      <Avatar src={c.avatarUrl} alt={c.displayName} size={56} className="mx-auto" />
                      <div className="mt-2 flex items-center justify-center gap-1">
                        <span className="truncate text-caption font-semibold">{c.displayName}</span>
                        {c.verified && <VerifiedBadge size={12} />}
                      </div>
                      <span className="text-micro text-ink-3">{c.followers} followers</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFollow(c.id, c.displayName)}
                      aria-pressed={isFollowing}
                      className={cn(
                        "mt-2.5 flex w-full items-center justify-center gap-1 rounded-full py-1.5 text-micro font-semibold transition-colors duration-state ease-calm active:scale-95",
                        isFollowing
                          ? "border border-line bg-transparent text-ink-2"
                          : "bg-accent text-accent-ink"
                      )}
                    >
                      {isFollowing && <Check size={12} strokeWidth={2.4} />}
                      {isFollowing ? "Following" : "Follow"}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-rmd border border-line bg-surface p-4">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="text-headline">Visit Official Brands</h2>
                <p className="text-caption text-ink-3">Shop directly from verified flagships</p>
              </div>
              <VerifiedBadge size={16} />
            </div>
            <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4">
              {brands.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => router.push(`/brand/${b.id}`)}
                  className="flex w-[120px] shrink-0 flex-col items-center gap-3 text-center transition-transform duration-state ease-calm hover:scale-[0.98] active:scale-95"
                >
                  <span className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border border-line bg-surface-2 p-4 shadow-float">
                    <Avatar src={b.logoUrl} alt={b.name} size={48} />
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="truncate text-caption font-semibold">{b.name}</span>
                    {b.verified && <VerifiedBadge size={11} />}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-headline">Trending now</h2>
            <ResultsGrid items={videos} compact onOpen={openVideo} />
          </section>
        </div>
      )}
    </main>
  );
}

function ResultsGrid({
  items,
  compact = false,
  onOpen,
}: {
  items: VideoPost[];
  compact?: boolean;
  onOpen: (id: string) => void;
}) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
        <Search size={32} strokeWidth={1.75} className="mb-3 text-ink-3" />
        <p className="text-headline">No results</p>
        <p className="mt-1 text-body text-ink-3">Try a product name, brand, or creator.</p>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-1.5 px-4 pt-2">
      {items.map((v) => (
        <button
          key={v.id}
          type="button"
          onClick={() => onOpen(v.id)}
          className={cn(
            "group relative overflow-hidden rounded-rmd bg-surface-2 text-left",
            compact ? "aspect-[3/4]" : "aspect-[9/14]"
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={v.posterUrl}
            alt=""
            className="h-full w-full object-cover transition-transform duration-state ease-calm group-active:scale-[0.98]"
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
            <p className="mt-0.5 text-micro tabular-nums text-ink-3">{formatCount(v.likes)} likes</p>
          </div>
        </button>
      ))}
    </div>
  );
}
