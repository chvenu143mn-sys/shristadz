"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, SearchX, SlidersHorizontal } from "lucide-react";
import type { Brand, Creator, Product, VideoPost } from "@/types";
import { formatCount, formatPrice } from "@/utils/format";
import { Avatar } from "@/components/ui/Avatar";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { VerifiedBadge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";
import { TopBar } from "@/components/ui/TopBar";
import { SearchRowsSkeleton } from "@/components/ui/Skeleton";
import { cn } from "@/utils/cn";
import { apiCreatorCard } from "@/features/feed/mappers";
import { detectAffiliate } from "@/lib/product-url";
import {
  BEAUTY_CONCERNS,
  BEAUTY_PROFILE_KEY,
  PRICE_BANDS,
  SKIN_TYPES,
  VIDEO_CONTENT_TYPES,
  defaultBeautyProfile,
  type BeautyProfile,
} from "@/lib/constants";
import { storageService } from "@/services/storage";

type Tab = "all" | "videos" | "creators" | "brands" | "products";

type Filters = {
  skinType: string | null;
  concern: string | null;
  priceBand: string | null;
  contentType: string | null;
};

const emptyFilters: Filters = { skinType: null, concern: null, priceBand: null, contentType: null };

const TABS: { id: Tab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "videos", label: "Videos" },
  { id: "creators", label: "Creators" },
  { id: "brands", label: "Brands" },
  { id: "products", label: "Products" },
];

function mapSearchVideo(raw: any): VideoPost {
  const creator = raw.creator ?? {};
  return {
    id: raw.id,
    creator: apiCreatorCard({
      id: creator.id,
      username: creator.username,
      name: creator.name,
      image: creator.image,
      isVerified: creator.isVerified,
      followerCount: 0,
      creatorProfile: creator.creatorProfile,
    }),
    product: {
      id: raw.id,
      title: raw.title,
      brand: "",
      brandId: creator.id || "",
      price: 0,
      currency: "INR",
      rating: 0,
      reviewCount: 0,
      imageUrl: raw.thumbnailUrl || "",
      sourceUrl: "",
      tags: [],
      isAffiliate: false,
    },
    caption: raw.title || raw.description || "",
    videoUrl: raw.videoUrl || "",
    posterUrl: raw.thumbnailUrl || "",
    likes: raw._count?.likes ?? raw.likeCount ?? 0,
    comments: raw._count?.comments ?? raw.commentCount ?? 0,
    shares: raw.shareCount ?? 0,
    saves: raw.saveCount ?? 0,
    liked: false,
    saved: false,
    music: "Original audio",
    category: raw.category?.slug || "General",
    createdAt: raw.createdAt || "",
    contentType: raw.contentType || "REVIEW",
    skinTypes: Array.isArray(raw.skinTypes) ? raw.skinTypes : [],
    concerns: Array.isArray(raw.concerns) ? raw.concerns : [],
    priceBand: raw.priceBand ?? null,
  };
}

function mapSearchBrand(raw: any): Brand {
  return {
    id: raw.id,
    name: raw.brandProfile?.brandName || raw.name || raw.username,
    logoUrl: raw.brandProfile?.logo || raw.image || "",
    bannerUrl: "",
    description: raw.brandProfile?.description || "",
    website: "",
    categories: [],
    followers: formatCount(raw._count?.followsReceived ?? 0),
    verified: !!raw.isVerified,
  };
}

function mapSearchProduct(raw: any): Product & { videoId: string } {
  const url = raw.url || "";
  return {
    id: raw.id,
    title: raw.title,
    brand: "",
    brandId: raw.video?.creatorId || "",
    price: parseFloat(String(raw.price ?? 0).replace(/[^0-9.]/g, "")) || 0,
    currency: "INR",
    rating: 0,
    reviewCount: 0,
    imageUrl: raw.imageUrl || raw.video?.thumbnailUrl || "",
    sourceUrl: url,
    tags: [],
    isAffiliate: !!raw.isAffiliate || detectAffiliate(url),
    videoId: raw.video?.id || "",
  };
}

function SearchResultsContent() {
  const params = useSearchParams();
  const q = (params.get("q") ?? "").trim();
  const router = useRouter();
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>("all");
  const [following, setFollowing] = useState<Record<string, boolean>>({});
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [creators, setCreators] = useState<Creator[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [products, setProducts] = useState<ReturnType<typeof mapSearchProduct>[]>([]);
  const [loading, setLoading] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [profileLoaded, setProfileLoaded] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      const profile = storageService.get<BeautyProfile>(BEAUTY_PROFILE_KEY, defaultBeautyProfile);
      setFilters((f) => ({
        ...f,
        skinType: f.skinType ?? profile.skinType ?? null,
        concern: f.concern ?? profile.concerns[0] ?? null,
        priceBand: f.priceBand ?? profile.priceBand ?? null,
      }));
      setProfileLoaded(true);
    });
  }, []);

  const [prevQ, setPrevQ] = useState(q);
  if (prevQ !== q) {
    setPrevQ(q);
    if (!q) {
      setVideos([]);
      setCreators([]);
      setBrands([]);
      setProducts([]);
    }
  }

  useEffect(() => {
    if (!q || !profileLoaded) return;
    let cancelled = false;
    const qs = new URLSearchParams({ q, type: "all" });
    if (filters.skinType) qs.set("skinType", filters.skinType);
    if (filters.concern) qs.set("concern", filters.concern);
    if (filters.priceBand) qs.set("priceBand", filters.priceBand);
    if (filters.contentType) qs.set("contentType", filters.contentType);
    fetch(`/api/search?${qs.toString()}`)
      .then((r) => {
        if (!cancelled) setLoading(true);
        return r.ok ? r.json() : null;
      })
      .then((json) => {
        if (cancelled || !json) return;
        setVideos((json.videos ?? []).map(mapSearchVideo));
        setCreators((json.creators ?? []).map((c: any) =>
          apiCreatorCard({ ...c, followerCount: c._count?.followsReceived ?? 0 })
        ));
        setBrands((json.brands ?? []).map(mapSearchBrand));
        setProducts((json.products ?? []).map(mapSearchProduct));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [q, filters, profileLoaded]);

  const activeFilterCount = [filters.skinType, filters.concern, filters.priceBand, filters.contentType].filter(Boolean).length;

  const toggleFilter = (key: keyof Filters, value: string) => {
    setFilters((f) => ({ ...f, [key]: f[key] === value ? null : value }));
  };

  const query = q.toLowerCase();

  const matchedVideos = useMemo(
    () => (query ? videos.filter((v) => v.caption.toLowerCase().includes(query) || v.product.title.toLowerCase().includes(query) || v.creator.displayName.toLowerCase().includes(query) || v.creator.username.toLowerCase().includes(query)) : []),
    [query, videos]
  );
  const matchedCreators = useMemo(
    () => (query ? creators.filter((c) => c.displayName.toLowerCase().includes(query) || c.username.toLowerCase().includes(query) || c.bio.toLowerCase().includes(query)) : []),
    [query, creators]
  );
  const matchedBrands = useMemo(
    () => (query ? brands.filter((b) => b.name.toLowerCase().includes(query) || b.description.toLowerCase().includes(query)) : []),
    [query, brands]
  );
  const matchedProducts = useMemo(
    () => (query ? products.filter((p) => p.title.toLowerCase().includes(query)) : []),
    [query, products]
  );

  const totalCount =
    matchedVideos.length + matchedCreators.length + matchedBrands.length + matchedProducts.length;

  const toggleFollow = (id: string, name: string) => {
    setFollowing((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      toast(next[id] ? `Following ${name}` : `Unfollowed ${name}`);
      return next;
    });
  };

  const openVideo = (id: string) => router.push(`/video/${id}`);

  const showEmpty =
    !loading &&
    q.length > 0 &&
    ((tab === "all" && totalCount === 0) ||
      (tab === "videos" && matchedVideos.length === 0) ||
      (tab === "creators" && matchedCreators.length === 0) ||
      (tab === "brands" && matchedBrands.length === 0) ||
      (tab === "products" && matchedProducts.length === 0));

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <div className="sticky top-0 z-header bg-bg">
        <TopBar title="Search" showBack onBack={() => router.back()} />
        <div
          role="tablist"
          aria-label="Result filters"
          className="no-scrollbar flex gap-1 overflow-x-auto border-b border-line px-4 pb-2"
        >
          {TABS.map((t) => {
            const isActive = tab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                aria-selected={isActive}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  "shrink-0 rounded-full px-4 py-1.5 text-caption font-medium transition-colors duration-state ease-calm active:scale-95",
                  isActive
                    ? "bg-white text-black"
                    : "bg-surface-2 text-ink-2 hover:bg-surface-2 hover:text-ink"
                )}
              >
                {t.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
            className={cn(
              "ml-auto flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-caption font-medium transition-colors duration-state ease-calm active:scale-95",
              filtersOpen || activeFilterCount > 0
                ? "bg-white text-black"
                : "bg-surface-2 text-ink-2 hover:bg-surface-2 hover:text-ink"
            )}
          >
            <SlidersHorizontal size={13} strokeWidth={2} aria-hidden />
            Filters
            {activeFilterCount > 0 && (
              <span className="tabular-nums">{activeFilterCount}</span>
            )}
          </button>
        </div>
        {filtersOpen && (
          <div className="space-y-3 border-b border-line px-4 py-3">
            <FilterRow
              label="Skin type"
              options={SKIN_TYPES}
              selected={filters.skinType}
              onSelect={(v) => toggleFilter("skinType", v)}
            />
            <FilterRow
              label="Concern"
              options={BEAUTY_CONCERNS}
              selected={filters.concern}
              onSelect={(v) => toggleFilter("concern", v)}
            />
            <FilterRow
              label="Budget"
              options={PRICE_BANDS}
              selected={filters.priceBand}
              onSelect={(v) => toggleFilter("priceBand", v)}
            />
            <FilterRow
              label="Video type"
              options={VIDEO_CONTENT_TYPES}
              selected={filters.contentType}
              onSelect={(v) => toggleFilter("contentType", v)}
            />
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={() => setFilters(emptyFilters)}
                className="text-caption font-medium text-ink-2 transition-colors duration-state ease-calm hover:text-ink"
              >
                Clear all filters
              </button>
            )}
          </div>
        )}
      </div>

      {loading && q ? (
        <SearchRowsSkeleton />
      ) : showEmpty ? (
        <EmptyState query={q} tab={tab} />
      ) : (
        <div className="space-y-8 pt-3">
          {(tab === "all" || tab === "creators") && matchedCreators.length > 0 && (
            <section aria-label="Creators">
              {tab === "all" && <SectionHeader label="Creators" />}
              <ul className="space-y-1 px-4">
                {matchedCreators.map((c) => {
                  const isFollowing = !!following[c.id];
                  return (
                    <li key={c.id}>
                      <div className="flex items-center gap-3 rounded-rmd px-1 py-2 transition-colors duration-state ease-calm hover:bg-surface">
                        <button
                          type="button"
                          onClick={() => router.push(`/creator/${c.id}`)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <Avatar src={c.avatarUrl} alt={c.displayName} size={44} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <span className="truncate text-body font-semibold text-ink">
                                {c.displayName}
                              </span>
                              {c.verified && <VerifiedBadge size={13} />}
                            </div>
                            <span className="text-caption text-ink-3">
                              @{c.username} · <span className="tabular-nums">{c.followers}</span> followers
                            </span>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFollow(c.id, c.displayName)}
                          aria-pressed={isFollowing}
                          className={cn(
                            "flex shrink-0 items-center gap-1 rounded-full px-4 py-1.5 text-caption font-semibold transition-colors duration-state ease-calm active:scale-95",
                            isFollowing
                              ? "border border-line text-ink-2"
                              : "bg-white text-black"
                          )}
                        >
                          {isFollowing && <Check size={12} strokeWidth={2} />}
                          {isFollowing ? "Following" : "Follow"}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {(tab === "all" || tab === "brands") && matchedBrands.length > 0 && (
            <section aria-label="Brands">
              {tab === "all" && <SectionHeader label="Brands" />}
              <ul className="space-y-1 px-4">
                {matchedBrands.map((b) => {
                  const isFollowing = !!following[b.id];
                  return (
                    <li key={b.id}>
                      <div className="flex items-center gap-3 rounded-rmd px-1 py-2 transition-colors duration-state ease-calm hover:bg-surface">
                        <button
                          type="button"
                          onClick={() => router.push(`/brand/${b.id}`)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <Avatar src={b.logoUrl} alt={b.name} size={44} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <span className="truncate text-body font-semibold text-ink">
                                {b.name}
                              </span>
                              {b.verified && <VerifiedBadge size={13} />}
                            </div>
                            <span className="text-caption text-ink-3">
                              <span className="tabular-nums">{b.followers}</span> followers
                            </span>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFollow(b.id, b.name)}
                          aria-pressed={isFollowing}
                          className={cn(
                            "flex shrink-0 items-center gap-1 rounded-full px-4 py-1.5 text-caption font-semibold transition-colors duration-state ease-calm active:scale-95",
                            isFollowing
                              ? "border border-line text-ink-2"
                              : "bg-white text-black"
                          )}
                        >
                          {isFollowing && <Check size={12} strokeWidth={2} />}
                          {isFollowing ? "Following" : "Follow"}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {(tab === "all" || tab === "products") && matchedProducts.length > 0 && (
            <section aria-label="Products">
              {tab === "all" && <SectionHeader label="Products" />}
              <ul className="space-y-1 px-4">
                {matchedProducts.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => p.videoId && openVideo(p.videoId)}
                      disabled={!p.videoId}
                      className="flex w-full items-center gap-3 rounded-rmd px-1 py-2 text-left transition-colors duration-state ease-calm hover:bg-surface disabled:opacity-50"
                    >
                      <span className="h-12 w-12 shrink-0 overflow-hidden rounded-rsm bg-surface-2">
                        <OptimizedImage src={p.imageUrl} alt="" width={48} height={48} className="h-full w-full object-cover" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body font-medium text-ink">
                          {p.title}
                        </span>
                        <span className="text-caption text-ink-3">{p.brand}</span>
                      </span>
                      <span className="shrink-0 text-body font-semibold tabular-nums text-ink">
                        {formatPrice(p.price)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(tab === "all" || tab === "videos") && matchedVideos.length > 0 && (
            <section aria-label="Videos">
              {tab === "all" && <SectionHeader label="Videos" />}
              <div className="grid grid-cols-2 gap-1.5 px-4">
                {matchedVideos.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => openVideo(v.id)}
                    className="group relative aspect-[9/14] overflow-hidden rounded-rmd bg-surface-2 text-left"
                  >
                    <OptimizedImage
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
                        {v.product.title || v.caption}
                      </p>
                      <p className="mt-0.5 text-micro tabular-nums text-ink-3">
                        {formatCount(v.likes)} likes
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </main>
  );
}

function SectionHeader({ label }: { label: string }) {
  return <h2 className="mb-2 px-4 text-caption text-ink-3">{label}</h2>;
}

function FilterRow({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string;
  options: readonly { id: string; label: string }[];
  selected: string | null;
  onSelect: (value: string) => void;
}) {
  return (
    <div>
      <p className="mb-1.5 text-micro text-ink-3">{label}</p>
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
        {options.map((o) => {
          const isActive = selected === o.id;
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => onSelect(o.id)}
              aria-pressed={isActive}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1 text-caption font-medium transition-colors duration-state ease-calm active:scale-95",
                isActive
                  ? "border-transparent bg-white text-black"
                  : "border-line bg-surface text-ink-2 hover:text-ink"
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function EmptyState({ query, tab }: { query: string; tab: Tab }) {
  const label = tab === "all" ? "results" : tab;
  return (
    <div className="flex flex-col items-center justify-center px-6 py-24 text-center">
      <SearchX size={24} strokeWidth={1.75} className="mb-4 text-ink-3" aria-hidden />
      <p className="text-headline text-ink">No {label} found</p>
      <p className="mt-1.5 max-w-[260px] text-body text-ink-3">
        {query ? (
          <>Nothing matches &ldquo;{query}&rdquo;. Try a different product, creator, or brand.</>
        ) : (
          <>Type a search to see results.</>
        )}
      </p>
    </div>
  );
}

export default function SearchResultsPage() {
  return (
    <Suspense fallback={null}>
      <SearchResultsContent />
    </Suspense>
  );
}
