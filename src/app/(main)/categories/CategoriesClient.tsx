"use client";

import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { ChevronLeft, FileQuestion, LayoutGrid } from "lucide-react";
import { Avatar } from "@/lib/ui/Avatar";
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

  if (loadError) {
    return (
      <div className="ct-root" role="main">
        <h1 className="sr-only">Categories</h1>
        <header className="ct-topbar">
          <div className="ct-topbar-left">
            <button type="button" aria-label="Back" onClick={() => goBack()} className="ct-backbtn">
              <ChevronLeft size={22} strokeWidth={2} />
            </button>
            <span className="ct-topbar-title">Categories</span>
          </div>
        </header>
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
        <header className="ct-topbar">
          <div className="ct-topbar-left">
            <button type="button" aria-label="Back" onClick={() => goBack()} className="ct-backbtn">
              <ChevronLeft size={22} strokeWidth={2} />
            </button>
            <span className="ct-topbar-title">Categories</span>
          </div>
        </header>
        <div className="ct-empty">
          <LayoutGrid size={40} strokeWidth={1.5} aria-hidden="true" className="text-ink-3" />
          <p className="ct-empty-title">No categories yet</p>
          <p className="ct-empty-sub">Categories will appear here as creators tag their videos.</p>
        </div>
      </div>
    );
  }

  const sorted = [...categories].sort((a, b) => (b.videoCount ?? 0) - (a.videoCount ?? 0));

  return (
    <div className="ct-root" role="main">
      <h1 className="sr-only">Categories</h1>
      <header className="ct-topbar">
        <div className="ct-topbar-left">
          <button type="button" aria-label="Back" onClick={() => goBack()} className="ct-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <span className="ct-topbar-title">Categories</span>
        </div>
      </header>

      <div className="ct-grid" style={{ paddingTop: 12 }}>
        {sorted.map((c) => {
          const label = c.label ?? "";
          const icon = CATEGORY_ICONS[label.toLowerCase()] ?? "📹";
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => router.push(`/category/${c.slug}`)}
              className="ct-card"
            >
              {c.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.imageUrl} alt={label} loading="lazy" />
              ) : (
                <div
                  className="flex h-full w-full items-center justify-center"
                  style={{ background: "var(--ct-surface-2)" }}
                >
                  <span style={{ fontSize: 36 }}>{icon}</span>
                </div>
              )}
              <span className="ct-card-scrim" />
              <span className="ct-card-meta">
                <span className="ct-card-title">{label || "Category"}</span>
                <span className="ct-card-likes">
                  {(c.videoCount ?? 0).toLocaleString("en-IN")} videos
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
