"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Search, X, Check, Flame, ChevronRight } from "lucide-react";
import { trendingSearches } from "@/lib/constants";
import type { Brand, Category, Creator, Product, VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { Avatar } from "@/components/ui/Avatar";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { VerifiedBadge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/utils/cn";

type ProductWithVideo = Product & { videoId?: string };

export function DiscoverClient({
  videos,
  products,
  creators,
  brands,
  categories,
}: {
  videos: VideoPost[];
  products: ProductWithVideo[];
  creators: Creator[];
  brands: Brand[];
  categories: Category[];
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [following, setFollowing] = useState<Record<string, boolean>>({});
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { toast } = useToast();

  const openVideo = (id: string) => router.push(`/feed?v=${id}`);

  const submitSearch = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    router.push(`/search/results?q=${encodeURIComponent(trimmed)}`);
  };

  const expandSearch = () => {
    setSearchOpen(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setQuery("");
  };

  const toggleFollow = (id: string, name: string) => {
    setFollowing((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      toast(next[id] ? `Following ${name}` : `Unfollowed ${name}`);
      return next;
    });
  };

  const hasVideos = videos.length > 0;
  const hasProducts = products.length > 0;
  const hasCreators = creators.length > 0;
  const hasBrands = brands.length > 0;

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-header border-b border-line bg-bg"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="px-4 pb-3 pt-4">
          {!searchOpen ? (
            <div className="flex items-center justify-between">
              <h1 className="text-display tracking-tight">Discover</h1>
              <button
                type="button"
                onClick={expandSearch}
                aria-label="Search"
                className="flex h-10 w-10 items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink active:scale-95"
              >
                <Search size={22} strokeWidth={1.75} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <div className="flex flex-1 items-center gap-2 rounded-full bg-surface-2 px-3.5">
                <Search size={20} strokeWidth={1.75} className="shrink-0 text-ink-3" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submitSearch(query);
                  }}
                  placeholder="Products, creators, brands"
                  className="flex-1 bg-transparent py-2.5 text-body placeholder:text-ink-3 focus:outline-none"
                  aria-label="Search"
                  enterKeyHint="search"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear"
                    className="shrink-0 text-ink-3 hover:text-ink"
                  >
                    <X size={16} strokeWidth={1.75} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={closeSearch}
                className="text-caption font-semibold text-ink-2 transition-colors duration-state ease-calm hover:text-ink"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        {searchOpen && (
          <div className="px-4 pb-3">
            <div className="mb-2 flex items-center gap-1.5">
              <Flame size={14} strokeWidth={1.75} className="text-ink-3" />
              <span className="text-caption text-ink-3">Trending searches</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {trendingSearches.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => submitSearch(s)}
                  className="rounded-full bg-surface-2 px-3.5 py-1.5 text-caption font-medium text-ink-2 transition-colors duration-state ease-calm hover:text-ink active:scale-95"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {searchOpen ? null : (
        <div className="space-y-8 pt-4">
          {categories.length > 0 && (
            <section>
              <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => router.push(`/category/${c.id}`)}
                    className="shrink-0 rounded-full bg-surface-2 px-4 py-2 text-caption font-medium text-ink-2 transition-colors duration-state ease-calm hover:text-ink active:scale-95"
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </section>
          )}

          {hasVideos && (
            <section>
              <div className="mb-3 flex items-center justify-between px-4">
                <h2 className="text-headline">Trending now</h2>
                <button
                  type="button"
                  onClick={() => router.push("/search/results?q=trending")}
                  className="text-caption font-semibold text-ink-2 transition-colors duration-state ease-calm hover:text-ink"
                >
                  See all
                </button>
              </div>
              <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">
                {videos.slice(0, 12).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => openVideo(v.id)}
                    className="group relative w-[68vw] max-w-[260px] shrink-0 snap-start overflow-hidden rounded-rmd bg-surface-2 text-left"
                    style={{ aspectRatio: "9 / 14" }}
                  >
                    <OptimizedImage
                      src={v.posterUrl}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-state ease-calm group-active:scale-[0.98]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-3">
                      <div className="flex items-center gap-1.5">
                        <Avatar src={v.creator.avatarUrl} alt={v.creator.displayName} size={20} />
                        <span className="truncate text-micro text-ink-2">{v.creator.username}</span>
                        {v.creator.verified && <VerifiedBadge size={10} />}
                      </div>
                      <p className="mt-1 line-clamp-1 text-micro font-medium text-ink">
                        {v.product.title}
                      </p>
                      <div className="mt-0.5 flex items-center gap-2">
                        {v.product.price > 0 && (
                          <span className="text-micro font-bold tabular-nums text-ink">
                            â‚¹{v.product.price}
                          </span>
                        )}
                        <span className="text-micro tabular-nums text-ink-3">
                          {formatCount(v.likes)} likes
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {hasProducts && (
            <section>
              <h2 className="mb-3 px-4 text-headline">Trending products</h2>
              <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
                {products.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => p.videoId && openVideo(p.videoId)}
                    disabled={!p.videoId}
                    className="w-[130px] shrink-0 overflow-hidden rounded-rmd border border-line bg-surface text-left transition-transform duration-state ease-calm active:scale-[0.98] disabled:opacity-50"
                  >
                    <span className="block aspect-square w-full overflow-hidden bg-surface-2">
                      <OptimizedImage
                        src={p.imageUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    </span>
                    <span className="block p-2.5">
                      <span className="block truncate text-caption font-semibold text-ink">
                        {p.title}
                      </span>
                      {p.brand && (
                        <span className="mt-0.5 block text-micro text-ink-3">{p.brand}</span>
                      )}
                      {p.price > 0 && (
                        <span className="mt-1.5 block text-body font-bold tabular-nums text-ink">
                          â‚¹{p.price}
                        </span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {hasCreators && (
            <section>
              <h2 className="mb-3 px-4 text-headline">Creators to follow</h2>
              <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-1">
                {creators.map((c) => {
                  const isFollowing = !!following[c.id];
                  return (
                    <div
                      key={c.id}
                      className="w-[128px] shrink-0 rounded-rmd border border-line bg-surface p-3 text-center"
                    >
                      <button
                        type="button"
                        onClick={() => router.push(`/creator/${c.id}`)}
                        className="w-full"
                      >
                        <Avatar src={c.avatarUrl} alt={c.displayName} size={56} className="mx-auto" />
                        <div className="mt-2 flex items-center justify-center gap-1">
                          <span className="truncate text-caption font-semibold">{c.displayName}</span>
                          {c.verified && <VerifiedBadge size={11} />}
                        </div>
                        <span className="text-micro text-ink-3">
                          <span className="tabular-nums">{c.followers}</span> followers
                        </span>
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
                        {isFollowing && <Check size={14} strokeWidth={1.75} />}
                        {isFollowing ? "Following" : "Follow"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {hasBrands && (
            <section>
              <div className="mb-3 flex items-center gap-1.5 px-4">
                <h2 className="text-headline">Featured brands</h2>
              </div>
              <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-1">
                {brands.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => router.push(`/brand/${b.id}`)}
                    className="flex w-[110px] shrink-0 flex-col items-center gap-2 text-center transition-transform duration-state ease-calm active:scale-95"
                  >
                    <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-line bg-surface-2">
                      <Avatar src={b.logoUrl} alt={b.name} size={40} />
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="truncate text-caption font-semibold">{b.name}</span>
                      {b.verified && <VerifiedBadge size={10} />}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="mb-3 px-4 text-headline">Just in</h2>
            {hasVideos ? (
              <div className="grid grid-cols-2 gap-1.5 px-4">
                {videos.slice(0, 10).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => openVideo(v.id)}
                    className="group relative overflow-hidden rounded-rmd bg-surface-2 text-left"
                    style={{ aspectRatio: "3 / 4" }}
                  >
                    <OptimizedImage
                      src={v.posterUrl}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-state ease-calm group-active:scale-[0.98]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-2">
                      <div className="flex items-center gap-1.5">
                        <Avatar src={v.creator.avatarUrl} alt={v.creator.displayName} size={16} />
                        <span className="truncate text-micro text-ink-2">{v.creator.username}</span>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-micro text-ink">
                        {v.product.title}
                      </p>
                      <p className="mt-0.5 text-micro tabular-nums text-ink-3">
                        {formatCount(v.likes)} likes
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <p className="text-headline text-ink">No videos yet</p>
                <p className="mt-1.5 text-body text-ink-3">
                  Be the first to share a product video.
                </p>
                <button
                  type="button"
                  onClick={() => router.push("/upload")}
                  className="mt-4 flex items-center gap-1.5 rounded-full bg-accent px-5 py-2.5 text-caption font-semibold text-accent-ink transition-transform duration-state ease-calm active:scale-95"
                >
                  Upload a video
                  <ChevronRight size={14} strokeWidth={2} />
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
