"use client";

import { useEffect, useMemo, useState, use } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, SearchX, ChevronDown } from "lucide-react";
import { apiCategory, apiVideo } from "@/features/feed/mappers";
import type { Category, VideoPost } from "@/types";
import { formatCount } from "@/utils/format";
import { Avatar } from "@/components/ui/Avatar";
import { cn } from "@/utils/cn";

type SortOption = "popular" | "latest" | "price-asc";

const SORT_OPTIONS: { id: SortOption; label: string }[] = [
  { id: "popular", label: "Popular" },
  { id: "latest", label: "Latest" },
  { id: "price-asc", label: "Price: Low to High" },
];

export default function CategoryPage(props: { params: Promise<{ id: string }> }) {
  const params = use(props.params);
  const { id } = params;
  const router = useRouter();
  const [sort, setSort] = useState<SortOption>("popular");
  const [sortOpen, setSortOpen] = useState(false);
  const [category, setCategory] = useState<Category | null | undefined>(undefined);
  const [videos, setVideos] = useState<VideoPost[]>([]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/categories").then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/feed?category=${encodeURIComponent(id)}&limit=50`).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([catsJson, feedJson]) => {
        if (cancelled) return;
        const found = (catsJson?.categories ?? []).find(
          (c: any) => c.slug === id || c.id === id
        );
        setCategory(found ? apiCategory(found) : null);
        setVideos((feedJson?.videos ?? []).map(apiVideo));
      })
      .catch(() => {
        if (!cancelled) setCategory(null);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const sorted = useMemo(() => {
    const list = [...videos];
    if (sort === "popular") return list.sort((a, b) => b.likes - a.likes);
    if (sort === "price-asc") return list.sort((a, b) => a.product.price - b.product.price);
    return list;
  }, [videos, sort]);

  if (category === undefined) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-bg">
        <p className="text-caption text-ink-3">Loadingâ€¦</p>
      </main>
    );
  }

  if (!category) {
    return (
      <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-bg px-6 text-center">
        <p className="text-headline text-ink">Category not found</p>
        <button
          type="button"
          onClick={() => router.back()}
          className="mt-4 text-caption font-semibold text-ink"
        >
          Go back
        </button>
      </main>
    );
  }

  const activeSortLabel = SORT_OPTIONS.find((s) => s.id === sort)?.label ?? "Popular";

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
          <h1 className="flex-1 truncate text-title font-bold tracking-tight">{category.label}</h1>

          <div className="relative">
            <button
              type="button"
              onClick={() => setSortOpen((v) => !v)}
              aria-expanded={sortOpen}
              aria-haspopup="listbox"
              className="flex items-center gap-1 rounded-full bg-surface-2 px-3 py-1.5 text-caption font-medium text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink active:scale-95"
            >
              {activeSortLabel}
              <ChevronDown
                size={13}
                strokeWidth={2}
                className={cn("transition-transform duration-state ease-calm", sortOpen && "rotate-180")}
                aria-hidden
              />
            </button>
            {sortOpen && (
              <>
                <button
                  type="button"
                  aria-label="Close sort menu"
                  className="fixed inset-0 z-nav cursor-default"
                  onClick={() => setSortOpen(false)}
                />
                <div
                  role="listbox"
                  aria-label="Sort options"
                  className="absolute right-0 top-full z-sheet mt-1.5 min-w-[180px] overflow-hidden rounded-rmd border border-line bg-surface shadow-sheet"
                >
                  {SORT_OPTIONS.map((opt) => {
                    const isActive = sort === opt.id;
                    return (
                      <button
                        key={opt.id}
                        role="option"
                        aria-selected={isActive}
                        type="button"
                        onClick={() => {
                          setSort(opt.id);
                          setSortOpen(false);
                        }}
                        className={cn(
                          "block w-full px-4 py-2.5 text-left text-caption font-medium transition-colors duration-state ease-calm",
                          isActive
                            ? "bg-surface-2 text-ink"
                            : "text-ink-2 hover:bg-surface hover:text-ink"
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {sorted.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-24 text-center">
          <SearchX size={24} strokeWidth={1.75} className="mb-4 text-ink-3" aria-hidden />
          <p className="text-headline text-ink">No videos yet</p>
          <p className="mt-1.5 text-body text-ink-3">
            Nothing in {category.label} yet. Check back soon.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-1.5 px-4 pt-3">
          {sorted.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => router.push(`/video/${v.id}`)}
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
                  {v.product.title} Â· â‚¹{v.product.price}
                </p>
                <p className="mt-0.5 text-micro tabular-nums text-ink-3">
                  {formatCount(v.likes)} likes
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
