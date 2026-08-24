"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Check, ChevronRight, Flame, Heart, Search } from "lucide-react";
import { TopBar } from "@/components/ui/TopBar";
import {
  BEAUTY_CONCERNS,
  BEAUTY_PROFILE_KEY,
  PRICE_BANDS,
  SKIN_TYPES,
  defaultBeautyProfile,
  trendingSearches,
  type BeautyProfile,
} from "@/lib/constants";
import { storageService } from "@/services/storage";
import type { Brand, Category, Creator, Product, VideoPost } from "@/types";
import { formatCount, formatPrice } from "@/utils/format";
import { Avatar } from "@/components/ui/Avatar";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { VerifiedBadge } from "@/components/ui/Badge";
import { DisclosureChip } from "@/components/ui/DisclosureChip";
import { useToast } from "@/components/ui/Toast";
import { useFollow } from "@/hooks/useFollow";
import { EmptyState } from "@/components/states/EmptyState";
import { DiscoveryPath } from "@/components/illustrations";
import { cn } from "@/utils/cn";
import { HINGLISH } from "@/lib/copy";
import { WeeklyStrip } from "@/components/WeeklyStrip";

type ProductWithVideo = Product & { videoId?: string };

type SectionKey = "top10" | "shop" | "creators" | "fresh";

const NEW_CUTOFF_MS = 3 * 24 * 60 * 60 * 1000;

function isNew(createdAt: string) {
  if (!createdAt) return false;
  const t = new Date(createdAt).getTime();
  return Number.isFinite(t) && Date.now() - t < NEW_CUTOFF_MS;
}

function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={reduce ? { duration: 0 } : { duration: 0.2, delay, ease: [0.2, 0.8, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
}

function SectionHead({
  heading,
  onSeeAll,
  icon,
}: {
  heading: string;
  onSeeAll?: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex h-10 items-center justify-between px-4">
      <h2 className="flex items-center gap-1.5 text-title text-ink">
        {icon}
        {heading}
      </h2>
      {onSeeAll && (
        <button
          type="button"
          onClick={onSeeAll}
          className="-mr-2 flex h-10 items-center gap-0.5 rounded-rmd px-2 text-label text-ink-2 transition-colors duration-state ease-calm hover:text-ink"
        >
          See all
          <ChevronRight size={16} strokeWidth={1.75} />
        </button>
      )}
    </div>
  );
}

function RankBadge({ n, pulse }: { n: number; pulse?: boolean }) {
  return (
    <span className="absolute left-0 top-0 z-overlay flex items-center gap-1.5 rounded-br-rmd rounded-tr-rmd bg-black/55 px-2.5 py-1.5 backdrop-blur-sm">
      {n === 1 && (
        <span className={cn("relative flex h-2 w-2", pulse && "animate-pulse")}>
          <span className="absolute inline-flex h-full w-full rounded-full bg-accent opacity-60 motion-safe:animate-ping" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
        </span>
      )}
      <span className="text-headline font-extrabold tabular-nums leading-none text-ink">
        {n === 1 ? "#1" : `#${n}`}
      </span>
    </span>
  );
}

function HeatRow({ video }: { video: VideoPost }) {
  return (
    <span className="flex items-center gap-1 text-micro tabular-nums text-ink-2">
      <Heart size={14} strokeWidth={1.75} className="text-like" aria-hidden="true" />
      {formatCount(video.likes)}
    </span>
  );
}

function ProductTag({ video }: { video: VideoPost }) {
  return (
    <span className="glass z-overlay flex max-w-full items-center gap-2 rounded-rmd p-1.5 pr-2.5">
      <span className="block h-8 w-8 shrink-0 overflow-hidden rounded-rsm bg-surface-2">
        <OptimizedImage src={video.product.imageUrl} alt="" className="h-full w-full object-cover" />
      </span>
      <span className="min-w-0">
        <span className="block max-w-[150px] truncate text-micro text-ink">{video.product.title}</span>
        {video.product.price > 0 ? (
          <span className="block text-micro font-bold tabular-nums text-ink">
            {formatPrice(video.product.price)}
          </span>
        ) : (
          <span className="block text-micro text-ink-2">In this video</span>
        )}
      </span>
    </span>
  );
}

function CreatorStripItem({ creator }: { creator: Creator }) {
  const router = useRouter();
  const { following, toggle } = useFollow(creator.id);
  return (
    <div className="flex w-[150px] shrink-0 flex-col rounded-rmd border border-line bg-surface p-3 text-center">
      <button
        type="button"
        onClick={() => router.push(`/creator/${creator.id}`)}
        className="w-full pb-2 transition-transform duration-state ease-calm active:scale-[0.98]"
      >
        <Avatar src={creator.avatarUrl} alt={creator.displayName} size={48} className="mx-auto" />
        <span className="mt-2 flex items-center justify-center gap-1">
          <span className="truncate text-label text-ink">{creator.displayName}</span>
          {creator.verified && <VerifiedBadge size={11} />}
        </span>
        <span className="mt-0.5 block truncate text-micro tabular-nums text-ink-3">
          {creator.followers} followers
        </span>
      </button>
      <button
        type="button"
        onClick={() => toggle(creator.displayName)}
        aria-pressed={following}
        className={cn(
          "mt-auto flex h-9 w-full items-center justify-center gap-1 rounded-rmd text-label transition-colors duration-state ease-calm active:scale-95",
          following ? "border border-line bg-transparent text-ink-2 hover:bg-surface-2" : "bg-ink text-bg"
        )}
      >
        {following && <Check size={16} strokeWidth={1.75} aria-hidden="true" />}
        {following ? "Following" : "Follow"}
      </button>
    </div>
  );
}

export function DiscoverClient({
  videos,
  newest,
  products,
  creators,
  brands,
  categories,
}: {
  videos: VideoPost[];
  newest: VideoPost[];
  products: ProductWithVideo[];
  creators: Creator[];
  brands: Brand[];
  categories: Category[];
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<SectionKey>("top10");
  const [skinFilter, setSkinFilter] = useState<string | null>(null);
  const [concernFilter, setConcernFilter] = useState<string | null>(null);
  const [bandFilter, setBandFilter] = useState<string | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const sectionRefs = useRef<Partial<Record<SectionKey, HTMLElement | null>>>({});
  const programmatic = useRef(false);
  const router = useRouter();
  const { toast } = useToast();
  const reduce = useReducedMotion();

  useEffect(() => {
    queueMicrotask(() => {
      const profile = storageService.get<BeautyProfile>(BEAUTY_PROFILE_KEY, defaultBeautyProfile);
      setSkinFilter(profile.skinType ?? null);
      setConcernFilter(profile.concerns[0] ?? null);
      setBandFilter(profile.priceBand ?? null);
      setProfileLoaded(true);
    });
  }, []);

  const hasAnyFilter = !!(skinFilter || concernFilter || bandFilter);

  const matchesFilters = (v: VideoPost) => {
    if (skinFilter && !(v.skinTypes ?? []).includes(skinFilter)) return false;
    if (concernFilter && !(v.concerns ?? []).includes(concernFilter)) return false;
    if (bandFilter && v.priceBand !== bandFilter) return false;
    return true;
  };

  const sourceVideos = hasAnyFilter ? videos.filter(matchesFilters) : videos;
  const sourceNewest = hasAnyFilter ? newest.filter(matchesFilters) : newest;

  const hero = sourceVideos[0];
  const second = sourceVideos[1];
  const third = sourceVideos[2];
  const rail = sourceVideos.slice(1, 10);
  const fresh = sourceNewest
    .filter((v) => !sourceVideos.some((t) => t.id === v.id))
    .slice(0, 10);

  const wornById = new Map<string, VideoPost>();
  for (const v of videos) {
    if (v.product?.id) wornById.set(v.product.id, v);
  }
  const shopProducts = products.slice(0, 6);
  const shopWornBy = (p: ProductWithVideo) =>
    wornById.get(p.id)?.creator.displayName ?? p.brand ?? "a creator";

  const hasVideos = sourceVideos.length > 0;
  const hasFresh = fresh.length > 0;
  const hasShop = shopProducts.length > 0;
  const hasCreators = creators.length > 0;
  const hasBrands = brands.length > 0 && hasShop;
  const hasAnything = hasVideos || hasFresh || hasShop || hasCreators || categories.length > 0;

  const navItems = useMemo(() => {
    const items: { key: SectionKey; label: string }[] = [];
    if (hasVideos) items.push({ key: "top10", label: "Top 10" });
    if (hasShop) items.push({ key: "shop", label: "Shop the look" });
    if (hasCreators) items.push({ key: "creators", label: "Creators" });
    if (hasFresh) items.push({ key: "fresh", label: "Fresh drop" });
    return items;
  }, [hasVideos, hasShop, hasCreators, hasFresh]);

  useEffect(() => {
    if (!reduce && typeof window !== "undefined") {
      const target = new URLSearchParams(window.location.search).get("s") as SectionKey | null;
      if (target && sectionRefs.current[target]) {
        programmatic.current = true;
        sectionRefs.current[target]?.scrollIntoView({ behavior: "smooth", block: "start" });
        window.setTimeout(() => {
          programmatic.current = false;
        }, 700);
      }
    }
  }, [reduce]);

  useEffect(() => {
    if (typeof window === "undefined" || navItems.length < 2) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (!visible) return;
        const key = visible.target.id as SectionKey;
        setActive(key);
        if (!programmatic.current) history.replaceState(null, "", `?s=${key}`);
      },
      { rootMargin: "-110px 0px -55% 0px", threshold: 0.05 }
    );
    for (const { key } of navItems) {
      const el = sectionRefs.current[key];
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [navItems]);

  const jumpTo = (key: SectionKey) => {
    programmatic.current = true;
    setActive(key);
    history.replaceState(null, "", `?s=${key}`);
    sectionRefs.current[key]?.scrollIntoView({
      behavior: reduce ? "auto" : "smooth",
      block: "start",
    });
    window.setTimeout(() => {
      programmatic.current = false;
    }, 700);
  };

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

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <TopBar
        variant="search"
        search={{
          value: query,
          onChange: setQuery,
          onClear: closeSearch,
          onSubmit: submitSearch,
          placeholder: "Products, creators, brands",
          inputRef,
        }}
        right={
          !searchOpen ? (
            <button
              type="button"
              onClick={expandSearch}
              aria-label="Search"
              className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink active:scale-95"
            >
              <Search size={24} strokeWidth={1.75} />
            </button>
          ) : undefined
        }
        className={searchOpen ? "border-line" : "border-transparent"}
      />

      {searchOpen && (
        <div className="animate-fade-in px-4 pb-4 pt-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Flame size={16} strokeWidth={1.75} className="text-ink-3" aria-hidden="true" />
              <span className="text-micro text-ink-3">Trending searches</span>
            </div>
            <button
              type="button"
              onClick={closeSearch}
              className="-mr-2 flex h-11 items-center rounded-rmd px-2 text-label text-ink-2 transition-colors duration-state ease-calm hover:text-ink"
            >
              Cancel
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {trendingSearches.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => submitSearch(s)}
                className="flex h-9 items-center rounded-full border border-line bg-surface px-3.5 text-label text-ink-2 transition-colors duration-state ease-calm hover:border-line-strong hover:text-ink active:scale-95"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {searchOpen ? null : hasAnything ? (
        <div className="pt-2">
          {categories.length > 0 && (
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
              {categories.slice(0, 8).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => router.push(`/category/${c.id}`)}
                  className="flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-label text-ink-2 transition-colors duration-state ease-calm hover:border-line-strong hover:text-ink active:scale-95"
                >
                  {c.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.imageUrl} alt="" className="h-5 w-5 shrink-0 rounded-full object-cover" />
                  )}
                  {c.label}
                </button>
              ))}
            </div>
          )}

          {profileLoaded && (
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
              {SKIN_TYPES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSkinFilter((f) => (f === s.id ? null : s.id))}
                  aria-pressed={skinFilter === s.id}
                  className={cn(
                    "flex h-8 shrink-0 items-center rounded-full border px-3.5 text-label transition-colors duration-state ease-calm active:scale-95",
                    skinFilter === s.id
                      ? "border-transparent bg-ink text-bg"
                      : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
                  )}
                >
                  {s.label} skin
                </button>
              ))}
              {BEAUTY_CONCERNS.slice(0, 6).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setConcernFilter((f) => (f === c.id ? null : c.id))}
                  aria-pressed={concernFilter === c.id}
                  className={cn(
                    "flex h-8 shrink-0 items-center rounded-full border px-3.5 text-label transition-colors duration-state ease-calm active:scale-95",
                    concernFilter === c.id
                      ? "border-transparent bg-ink text-bg"
                      : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
                  )}
                >
                  {c.label}
                </button>
              ))}
              {PRICE_BANDS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBandFilter((f) => (f === b.id ? null : b.id))}
                  aria-pressed={bandFilter === b.id}
                  className={cn(
                    "flex h-8 shrink-0 items-center rounded-full border px-3.5 text-label transition-colors duration-state ease-calm active:scale-95",
                    bandFilter === b.id
                      ? "border-transparent bg-ink text-bg"
                      : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
                  )}
                >
                  {b.label}
                </button>
              ))}
            </div>
          )}

          {navItems.length > 1 && (
            <nav
              aria-label="Explore sections"
              className="sticky top-[56px] z-30 -mx-0 flex gap-1 border-b border-line bg-bg/90 px-3 py-2 backdrop-blur-md md:top-0"
            >
              {navItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => jumpTo(item.key)}
                  aria-current={active === item.key ? "true" : undefined}
                  className={cn(
                    "flex h-8 items-center rounded-full px-3.5 text-label transition-colors duration-state ease-calm active:scale-95",
                    active === item.key ? "bg-ink text-bg" : "text-ink-2 hover:text-ink"
                  )}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          )}

          {hasAnyFilter && !hasVideos && !hasFresh && (
            <div className="mx-4 mt-4 rounded-rmd border border-line bg-surface p-4">
              <p className="text-body font-semibold text-ink">No videos match those filters yet</p>
              <p className="mt-1 text-caption text-ink-3">
                Try clearing a filter, or search for the exact product you&apos;re doubting.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSkinFilter(null);
                  setConcernFilter(null);
                  setBandFilter(null);
                }}
                className="mt-3 flex h-9 items-center rounded-full bg-white px-4 text-caption font-semibold text-black transition-colors duration-state ease-calm active:scale-95"
              >
                Clear filters
              </button>
            </div>
          )}

          <WeeklyStrip />

          {hasVideos && (
            <section
              ref={(el) => {
                sectionRefs.current.top10 = el;
              }}
              id="top10"
              aria-label="Top 10 this week"
              className="scroll-mt-28 pt-4"
            >
              <SectionHead
                heading={HINGLISH.top10}
                onSeeAll={() => router.push("/trending")}
                icon={<Flame size={16} strokeWidth={2} className="text-ink" aria-hidden="true" />}
              />
              {hero && (
                <Reveal>
                  <div className="grid grid-cols-[2fr_1fr] gap-2 px-4">
                    <button
                      type="button"
                      onClick={() => openVideo(hero.id)}
                      className="group relative overflow-hidden rounded-rmd bg-surface-2 text-left transition-transform duration-state ease-calm active:scale-[0.98]"
                      style={{ aspectRatio: "3 / 4" }}
                    >
                      <OptimizedImage
                        src={hero.posterUrl}
                        alt=""
                        priority
                        className="h-full w-full object-cover transition-transform duration-sheet ease-calm md:group-hover:scale-[1.02]"
                      />
                      <div className="scrim absolute inset-0" />
                      <RankBadge n={1} pulse={!reduce} />
                      <DisclosureChip value={hero.disclosure} className="absolute right-1.5 top-1.5 z-overlay" />
                      <div className="absolute inset-x-0 bottom-0 p-3">
                        <div className="flex items-center gap-1.5">
                          <Avatar src={hero.creator.avatarUrl} alt={hero.creator.displayName} size={24} />
                          <span className="truncate text-headline text-ink">
                            {hero.creator.displayName}
                          </span>
                          {hero.creator.verified && <VerifiedBadge size={11} />}
                          <span className="ml-auto">
                            <HeatRow video={hero} />
                          </span>
                        </div>
                        <div className="mt-2">
                          {hero.disclosure && (
                            <span className="glass mb-2 inline-block rounded-full px-2 py-0.5 text-micro text-ink-2">
                              {hero.disclosure}
                            </span>
                          )}
                          <ProductTag video={hero} />
                        </div>
                      </div>
                    </button>
                    <div className="flex flex-col gap-2">
                      {[second, third].map(
                        (v, i) =>
                          v && (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => openVideo(v.id)}
                              className="group relative flex-1 overflow-hidden rounded-rmd bg-surface-2 text-left transition-transform duration-state ease-calm active:scale-[0.98]"
                              style={{ aspectRatio: "3 / 4" }}
                            >
                              <OptimizedImage
                                src={v.posterUrl}
                                alt=""
                                className="h-full w-full object-cover transition-transform duration-sheet ease-calm md:group-hover:scale-[1.03]"
                              />
                              <div className="scrim absolute inset-0" />
                              <RankBadge n={i + 2} />
                              <DisclosureChip value={v.disclosure} className="absolute right-1.5 top-1.5 z-overlay" />
                              <div className="absolute inset-x-0 bottom-0 p-2">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="truncate text-micro text-ink">
                                    {v.creator.displayName}
                                  </span>
                                  <HeatRow video={v} />
                                </div>
                              </div>
                            </button>
                          )
                      )}
                    </div>
                  </div>
                </Reveal>
              )}
              {rail.length > 0 && (
                <Reveal className="mt-3">
                  <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 pb-1">
                    {rail.map((v, i) => {
                      const rank = i + 2;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => openVideo(v.id)}
                          className={cn(
                            "group relative shrink-0 snap-start overflow-hidden rounded-rmd bg-surface-2 text-left transition-transform duration-state ease-calm active:scale-[0.98]",
                            rank <= 4 ? "w-[42vw] max-w-[168px]" : "w-[30vw] max-w-[124px]"
                          )}
                          style={{ aspectRatio: "3 / 4" }}
                        >
                          <OptimizedImage
                            src={v.posterUrl}
                            alt=""
                            className="h-full w-full object-cover transition-transform duration-sheet ease-calm md:group-hover:scale-[1.03]"
                          />
                          <div className="scrim absolute inset-0" />
                          <span className="absolute left-2 top-2 z-overlay text-headline font-extrabold tabular-nums text-ink drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
                            #{rank}
                          </span>
                          <DisclosureChip value={v.disclosure} className="absolute right-1.5 top-1.5 z-overlay" />
                          <div className="absolute inset-x-0 bottom-0 p-2">
                            <div className="flex items-center gap-1">
                              <Avatar src={v.creator.avatarUrl} alt={v.creator.displayName} size={16} />
                              <span className="truncate text-micro text-ink">
                                {v.creator.displayName}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center justify-between gap-1.5">
                              <span className="truncate text-micro text-ink-2">{v.product.title}</span>
                              <HeatRow video={v} />
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </Reveal>
              )}
            </section>
          )}

          {hasShop && (
            <section
              ref={(el) => {
                sectionRefs.current.shop = el;
              }}
              id="shop"
              aria-label="Shop the look"
              className="scroll-mt-28 pt-7"
            >
              <SectionHead heading={HINGLISH.shopTheLook} onSeeAll={() => router.push("/trending")} />
              <div className="grid grid-cols-2 gap-3 px-4">
                {shopProducts.map((p, i) => (
                  <Reveal key={p.id} delay={reduce ? 0 : i * 0.04}>
                    <button
                      type="button"
                      onClick={() => router.push(`/product/${p.id}`)}
                      className="group w-full overflow-hidden rounded-rmd border border-line bg-surface text-left transition-transform duration-state ease-calm active:scale-[0.98]"
                    >
                      <span className="relative block aspect-square w-full overflow-hidden bg-surface-2">
                        <OptimizedImage
                          src={p.imageUrl}
                          alt=""
                          className="h-full w-full object-cover transition-transform duration-sheet ease-calm md:group-hover:scale-[1.04]"
                        />
                        <span className="scrim absolute inset-0" />
                        <span className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 p-2">
                          <span className="rounded-full bg-black/55 px-2 py-0.5 text-micro text-ink backdrop-blur-sm">
                            Worn by {shopWornBy(p)}
                          </span>
                        </span>
                      </span>
                      <span className="block p-2.5">
                        <span className="flex items-start justify-between gap-1">
                          <span className="line-clamp-2 text-label text-ink">{p.title}</span>
                          <ArrowUpRight
                            size={16}
                            strokeWidth={1.75}
                            className="mt-0.5 shrink-0 text-ink-3 transition-colors duration-state ease-calm group-hover:text-ink"
                            aria-hidden="true"
                          />
                        </span>
                        {p.price > 0 ? (
                          <span className="mt-1 block text-body font-bold tabular-nums text-ink">
                            {formatPrice(p.price)}
                          </span>
      ) : (
                          <span className="mt-1 block text-body text-ink-3">See in video</span>
                        )}
                      </span>
                    </button>
                  </Reveal>
                ))}
              </div>
              {hasBrands && (
                <div className="no-scrollbar -mx-4 mt-4 flex items-center gap-5 overflow-x-auto px-4 pb-1">
                  {brands.slice(0, 8).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => router.push(`/brand/${b.id}`)}
                      className="flex shrink-0 items-center gap-2 text-left transition-transform duration-state ease-calm active:scale-95"
                    >
                      <Avatar src={b.logoUrl} alt={b.name} size={40} />
                      <span>
                        <span className="flex items-center gap-1">
                          <span className="truncate text-micro text-ink">{b.name}</span>
                          {b.verified && <VerifiedBadge size={10} />}
                        </span>
                        <span className="block text-micro tabular-nums text-ink-3">
                          {b.followers}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {hasCreators && (
            <>
              <div className="px-4 pb-1 pt-8">
                <p className="text-display font-bold leading-tight text-ink">
                  Creators setting this week’s look.
                </p>
                <p className="mt-1 text-body text-ink-3">
                  Follow them to see what charts next.
                </p>
              </div>
              <section
                ref={(el) => {
                  sectionRefs.current.creators = el;
                }}
                id="creators"
                aria-label="Creators to follow"
                className="scroll-mt-28 pt-3"
              >
                <SectionHead heading={HINGLISH.creatorsToFollow} />
                <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
                  {creators.map((c) => (
                    <CreatorStripItem key={c.id} creator={c} />
                  ))}
                </div>
              </section>
            </>
          )}

          {hasFresh && (
            <section
              ref={(el) => {
                sectionRefs.current.fresh = el;
              }}
              id="fresh"
              aria-label="Fresh drop"
              className="scroll-mt-28 pt-7"
            >
              <SectionHead heading={HINGLISH.freshDrop} />
              <div className="grid grid-cols-2 gap-3 px-4">
                {fresh.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => openVideo(v.id)}
                    className="group relative overflow-hidden rounded-rmd bg-surface-2 text-left transition-transform duration-state ease-calm active:scale-[0.98]"
                    style={{ aspectRatio: "3 / 4" }}
                  >
                    <OptimizedImage
                      src={v.posterUrl}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-sheet ease-calm md:group-hover:scale-[1.03]"
                    />
                    <div className="scrim absolute inset-0" />
                    <DisclosureChip value={v.disclosure} className="absolute right-1.5 top-1.5 z-overlay" />
                    {isNew(v.createdAt) && (
                      <span className="glass absolute left-2 top-2 z-overlay rounded-full px-2 py-0.5 text-micro text-ink">
                        New
                      </span>
                    )}
                    <div className="absolute inset-x-0 bottom-0 p-2.5">
                      <div className="flex items-center gap-1.5">
                        <Avatar src={v.creator.avatarUrl} alt={v.creator.displayName} size={20} />
                        <span className="truncate text-micro text-ink-2">{v.creator.username}</span>
                        {v.creator.verified && <VerifiedBadge size={10} />}
                      </div>
                      <p className="mt-1 line-clamp-2 text-micro font-semibold text-ink">
                        {v.product.title}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <EmptyState
        illustration={<DiscoveryPath size={120} animate={!reduce} className="mb-1" />}
        title={HINGLISH.discoverEmptyTitle}
        description={HINGLISH.discoverEmptySub}
        actionLabel="Upload a video"
        onAction={() => router.push("/upload")}
        />
      )}
    </main>
  );
}
