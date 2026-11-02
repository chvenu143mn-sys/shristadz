"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { ChevronDown, ChevronLeft, FileQuestion, LayoutGrid, Video } from "lucide-react";
import type { Category, VideoPost } from "@/types";
import { formatCount, formatPrice } from "@/utils/format";
import { Avatar } from "@/lib/ui/Avatar";
import { Button } from "@/lib/ui/Button";
import { COPY } from "@/lib/copy";
import "@/features/category/category.css";

type SortOption = "popular" | "latest" | "price-asc";

const SORT_OPTIONS: { id: SortOption; label: string }[] = [
  { id: "popular", label: "Popular" },
  { id: "latest", label: "Latest" },
  { id: "price-asc", label: "Price: Low to High" },
];

export default function CategoryClient({
  category,
  videos,
  canUpload = false,
}: {
  category: Category | null;
  videos: VideoPost[];
  /** Canonical creator capability of the viewer (flow state). */
  canUpload?: boolean;
}) {
  const router = useRouter();
  const goBack = useBack();
  const [sort, setSort] = useState<SortOption>("popular");
  const [sortOpen, setSortOpen] = useState(false);

  const sorted = useMemo(() => {
    const list = [...videos];
    if (sort === "popular") return list.sort((a, b) => b.likes - a.likes);
    if (sort === "price-asc") return list.sort((a, b) => a.product.price - b.product.price);
    if (sort === "latest") {
      const time = (v: VideoPost) => {
        const t = new Date(v.createdAt).getTime();
        return Number.isFinite(t) ? t : 0;
      };
      return list.sort((a, b) => time(b) - time(a));
    }
    return list;
  }, [videos, sort]);

    if (!category) {
    return (
      <div className="ct-root">
        <div className="ct-notfound">
          <FileQuestion size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <p className="ct-notfound-title">Category not found</p>
          <button type="button" onClick={goBack} className="ct-notfound-btn">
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
          <button type="button" onClick={goBack} className="ct-backbtn" aria-label="Back">
            <ChevronLeft size={22} strokeWidth={2} />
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
          <LayoutGrid size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <p className="ct-empty-title">{COPY.categoryEmptyTitle}</p>
          <p className="ct-empty-sub">
            {category.label} · {COPY.categoryEmptySub}
          </p>
          {canUpload ? (
            <Button variant="primary" size="md" onClick={() => router.push("/upload")} style={{ marginTop: 8 }}>
              {COPY.categoryEmptyCta}
            </Button>
          ) : null}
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
