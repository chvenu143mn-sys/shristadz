"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { ArrowRight, ChevronLeft, FileQuestion, LayoutGrid } from "lucide-react";
import type { Category, VideoPost } from "@/types";
import { formatCount, formatPrice } from "@/utils/format";
import { Button } from "@/lib/ui/Button";
import { useContent } from "@/lib/use-content";
import "@/features/category/category.css";

type SortOption = "popular" | "latest" | "price-asc";

const SORT_OPTIONS: { id: SortOption; key: "popular" | "latest" | "price" }[] = [
  { id: "popular", key: "popular" },
  { id: "latest", key: "latest" },
  { id: "price-asc", key: "price" },
];

export default function CategoryClient({
  category,
  videos,
  canUpload = false,
  categories = [],
}: {
  category: Category | null;
  videos: VideoPost[];
  /** Canonical creator capability of the viewer (flow state). */
  canUpload?: boolean;
  /** Sibling categories for the "people also browse" chip row. */
  categories?: Array<{ id: string; slug: string; name: string }>;
}) {
  const router = useRouter();
  const goBack = useBack();
  const [sort, setSort] = useState<SortOption>("popular");

  const { entries: t } = useContent({
    "states.category_empty_title": "Nothing here yet",
    "states.category_empty_sub": "No videos in this category yet. Share the first one.",
    "states.category_empty_cta": "Upload a video",
    "states.category_not_found": "Category not found",
    "states.category_go_back": "Go back",
    "ui.back_label": "Back",
    "category.sort_popular": "Popular",
    "category.sort_latest": "Latest",
    "category.sort_price": "Price: Low to High",
    "category.sort_options": "Sort options",
  });
  const sortLabels: Record<"popular" | "latest" | "price", string> = {
    popular: t["category.sort_popular"],
    latest: t["category.sort_latest"],
    price: t["category.sort_price"],
  };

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

  const siblings = useMemo(
    () => categories.filter((c) => c.id !== category?.id && c.slug !== category?.id).slice(0, 8),
    [categories, category],
  );

  if (!category) {
    return (
      <div className="ct-root" role="main">
        <div className="ct-empty">
          <FileQuestion size={38} strokeWidth={1.5} aria-hidden="true" />
          <p className="ct-empty__t">{t["states.category_not_found"]}</p>
          <button type="button" onClick={goBack} className="ct-empty__cta">
            {t["states.category_go_back"]}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="ct-root" role="main">
      <header className="ct-bar">
        <button type="button" onClick={goBack} className="ct-backbtn" aria-label={t["ui.back_label"]}>
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
      </header>

      <div className="ct-head">
        <h1 className="ct-h">{category.label}</h1>
        <p className="ct-sub">
          {sorted.length} {sorted.length === 1 ? "video" : "videos"} · What creators actually bought, used and kept.
        </p>
      </div>

      <div className="ct-seg" role="group" aria-label={t["category.sort_options"]}>
        {SORT_OPTIONS.map((opt) => {
          const on = sort === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={on}
              onClick={() => setSort(opt.id)}
              className={`ct-seg__t${on ? " is-on" : ""}`}
            >
              {sortLabels[opt.key]}
            </button>
          );
        })}
      </div>

      {sorted.length === 0 ? (
        <div className="ct-empty">
          <LayoutGrid size={38} strokeWidth={1.5} aria-hidden="true" />
          <p className="ct-empty__t">{t["states.category_empty_title"]}</p>
          <p className="ct-empty__s">
            {category.label} · {t["states.category_empty_sub"]}
          </p>
          {canUpload ? (
            <Button variant="primary" size="md" onClick={() => router.push("/upload")}>
              {t["states.category_empty_cta"]}
            </Button>
          ) : null}
        </div>
      ) : (
        <section className="ct-grp">
          <div className="ct-grp__t">
            In {category.label.toLowerCase()} <span>{sorted.length}</span>
          </div>
          <ul className="ct-list">
            {sorted.map((v) => {
              const price = formatPrice(v.product.price);
              return (
                <li key={v.id}>
                  <button type="button" className="ct-row" onClick={() => router.push(`/video/${v.id}`)}>
                    <span className="ct-row__img">
                      {v.posterUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={v.posterUrl} alt="" loading="lazy" decoding="async" />
                      ) : null}
                    </span>
                    <span className="ct-row__id">
                      <b>{v.product.title}</b>
                      <span>
                        @{v.creator.username} · {formatCount(v.likes)} likes
                      </span>
                      {price ? <span className="ct-row__price">{price}</span> : null}
                    </span>
                    <ArrowRight aria-hidden="true" className="ct-row__go" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {siblings.length > 0 ? (
        <section className="ct-grp">
          <div className="ct-grp__t">People also browse</div>
          <div className="ct-chips">
            {siblings.map((c) => (
              <button
                key={c.id}
                type="button"
                className="ct-chip"
                onClick={() => router.push(`/category/${c.slug || c.id}`)}
              >
                {c.name}
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
