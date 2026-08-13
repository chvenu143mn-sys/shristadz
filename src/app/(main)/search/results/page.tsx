"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, Search, Check, SearchX } from "lucide-react";
import type { Brand, Creator, Product, VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { Avatar } from "@/components/ui/Avatar";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { VerifiedBadge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/utils/cn";
import { apiCreatorCard } from "@/features/feed/mappers";

type Tab = "all" | "videos" | "creators" | "brands" | "products";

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
      currency: "USD",
      rating: 0,
      reviewCount: 0,
      imageUrl: raw.thumbnailUrl || "",
      sourceUrl: "",
      tags: [],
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
  return {
    id: raw.id,
    title: raw.title,
    brand: "",
    brandId: raw.video?.creatorId || "",
    price: parseFloat(String(raw.price ?? 0).replace(/[^0-9.]/g, "")) || 0,
    currency: "USD",
    rating: 0,
    reviewCount: 0,
    imageUrl: raw.imageUrl || raw.video?.thumbnailUrl || "",
    sourceUrl: raw.url || "",
    tags: [],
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
    if (!q) return;
    let cancelled = false;
    fetch(`/api/search?q=${encodeURIComponent(q)}&type=all`)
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
  }, [q]);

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
      <header
        className="sticky top-0 z-header border-b border-line bg-bg"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="flex items-center gap-2 px-2 pb-2 pt-2.5">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Back"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink active:scale-95"
          >
            <ChevronLeft size={22} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => router.push("/search")}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-surface-2 px-3.5 py-2.5 text-left transition-colors duration-state ease-calm hover:bg-surface-2"
          >
            <Search size={15} strokeWidth={1.75} className="shrink-0 text-ink-3" aria-hidden />
            <span className={cn("truncate text-body", q ? "text-ink" : "text-ink-3")}>
              {q || "Search"}
            </span>
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Result filters"
          className="no-scrollbar flex gap-1 overflow-x-auto px-4 pb-2"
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
        </div>
      </header>

      {loading && q ? (
        <div className="flex items-center justify-center py-24 text-caption text-ink-3">
          Searchingâ€¦
        </div>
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
                              @{c.username} Â· <span className="tabular-nums">{c.followers}</span> followers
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
                        â‚¹{p.price}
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
