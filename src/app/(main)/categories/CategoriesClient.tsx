"use client";

import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { ChevronLeft, LayoutGrid } from "lucide-react";
import { LoadError } from "@/components/states/LoadError";
import "@/features/category/category.css";

type Category = {
  id: string;
  label: string;
  slug: string;
  icon?: string;
  imageUrl?: string | null;
  videoCount?: number;
};

const CATEGORY_ICONS: Record<string, string> = {
  fashion: "👗",
  beauty: "💄",
  food: "🍽",
  travel: "✈️",
  tech: "📱",
  gaming: "🎮",
  music: "🎵",
  fitness: "💪",
  education: "📚",
  "home & garden": "🏡",
  "health & wellness": "🌿",
};

export default function CategoriesClient({
  categories,
  loadError = false,
}: {
  categories: Category[];
  loadError?: boolean;
}) {
  const router = useRouter();
  const goBack = useBack();

  const bar = (
    <header className="ct-bar">
      <button type="button" aria-label="Back" onClick={() => goBack()} className="ct-backbtn">
        <ChevronLeft size={22} strokeWidth={2} />
      </button>
    </header>
  );

  if (loadError) {
    return (
      <div className="ct-root" role="main">
        <h1 className="sr-only">Categories</h1>
        {bar}
        <LoadError
          title="Couldn't load categories"
          description="Something went wrong while fetching the category list. Check your connection and try again."
          compact
        />
      </div>
    );
  }

  if (categories.length === 0) {
    return (
      <div className="ct-root" role="main">
        <h1 className="sr-only">Categories</h1>
        {bar}
        <div className="ct-empty">
          <LayoutGrid size={38} strokeWidth={1.5} aria-hidden="true" />
          <p className="ct-empty__t">No categories yet</p>
          <p className="ct-empty__s">
            Categories appear here as creators tag their videos.
          </p>
        </div>
      </div>
    );
  }

  const sorted = [...categories].sort((a, b) => (b.videoCount ?? 0) - (a.videoCount ?? 0));

  return (
    <div className="ct-root" role="main">
      {bar}
      <div className="ct-head">
        <h1 className="ct-h">Categories</h1>
        <p className="ct-sub">Every shelf creators tag into. Pick one to browse it.</p>
      </div>

      <ul className="ct-grid">
        {sorted.map((c) => {
          const label = c.label ?? "";
          const icon = CATEGORY_ICONS[label.toLowerCase()] ?? "📹";
          const count = c.videoCount ?? 0;
          return (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => router.push(`/category/${c.slug}`)}
                className="ct-card"
              >
                <span className="ct-card__img">
                  {c.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.imageUrl} alt="" loading="lazy" />
                  ) : (
                    <span className="ct-card__icon" aria-hidden="true">
                      {icon}
                    </span>
                  )}
                </span>
                <span className="ct-card__n">
                  {count.toLocaleString("en-IN")}
                  <span className="sr-only"> videos</span>
                </span>
                <span className="ct-card__meta">
                  <b>{label || "Category"}</b>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
