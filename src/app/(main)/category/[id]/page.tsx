"use client";

import { useEffect, useMemo, useState, use } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";
import { apiCategory, apiVideo } from "@/features/feed/mappers";
import type { Category, VideoPost } from "@/types";
import { formatCount, formatPrice } from "@/utils/format";
import { Avatar } from "@/components/ui/Avatar";
import { HINGLISH } from "@/lib/copy";
import "@/features/category/category.css";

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
      fetch(`/api/feed?category=${encodeURIComponent(id)}&limit=50`).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([catsJson, feedJson]) => {
        if (cancelled) return;
        const found = (catsJson?.categories ?? []).find((c: any) => c.slug === id || c.id === id);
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
      <div className="ct-root">
        <div className="ct-loading">Loading…</div>
      </div>
    );
  }

  if (!category) {
    return (
      <div className="ct-root">
        <div className="ct-notfound">
          <p className="ct-notfound-title">Category not found</p>
          <button type="button" onClick={() => router.back()} className="ct-notfound-btn">
            Go back
          </button>
        </div>
      </div>
    );
  }

  const activeSortLabel = SORT_OPTIONS.find((s) => s.id === sort)?.label ?? "Popular";

  return (
    <div className="ct-root">
      <header className="ct-topbar">
        <div className="ct-topbar-left">
          <button type="button" onClick={() => router.back()} className="ct-backbtn" aria-label="Back">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6" /></svg>
          </button>
          {category.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={category.imageUrl} alt="" className="ct-topbar-img" />
          )}
          <span className="ct-topbar-title">{category.label}</span>
        </div>
        <div className="ct-sortwrap">
          <button
            type="button"
            onClick={() => setSortOpen((v) => !v)}
            aria-expanded={sortOpen}
            aria-haspopup="listbox"
            className="ct-sortbtn"
          >
            {activeSortLabel}
            <ChevronDown size={13} strokeWidth={2} className="ct-sort-chevron" aria-hidden />
          </button>
          {sortOpen && (
            <>
              <button type="button" aria-label="Close sort menu" className="ct-sort-scrim" onClick={() => setSortOpen(false)} />
              <div role="listbox" aria-label="Sort options" className="ct-sort-menu">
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
                      className={`ct-sort-option ${isActive ? "ct-sort-option--active" : ""}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </header>

      {sorted.length === 0 ? (
        <div className="ct-empty" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
          <DiscoveryPath size={120} variant="search" />
          <p className="ct-empty-title">{HINGLISH.categoryEmptyTitle}</p>
          <p className="ct-empty-sub">
            {category.label} · {HINGLISH.categoryEmptySub}
          </p>
        </div>
      ) : (
        <div className="ct-grid">
          {sorted.map((v) => (
            <button key={v.id} type="button" onClick={() => router.push(`/video/${v.id}`)} className="ct-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={v.posterUrl} alt="" loading="lazy" />
              <span className="ct-card-scrim" />
              <span className="ct-card-meta">
                <span className="ct-card-creator">
                  <Avatar src={v.creator.avatarUrl} alt={v.creator.displayName} size={18} />
                  <span>{v.creator.username}</span>
                </span>
                <span className="ct-card-title">
                  {v.product.title} · {formatPrice(v.product.price)}
                </span>
                <span className="ct-card-likes">{formatCount(v.likes)} likes</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
