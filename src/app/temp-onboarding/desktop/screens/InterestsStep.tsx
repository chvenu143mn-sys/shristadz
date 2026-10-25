"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Search,
  ArrowRight,
  Sparkles,
  Smartphone,
  Shirt,
  Heart,
  Dumbbell,
  Coffee,
  Gamepad2,
  Home,
  Palette,
  Compass,
  Watch,
  Flame,
} from "lucide-react";
import type { CategoryItem } from "../../types";

const DEFAULT_CATEGORIES: CategoryItem[] = [
  {
    id: "cat-1",
    name: "Fashion & Apparel",
    slug: "fashion",
    iconName: "Shirt",
    desc: "Outfits & styling",
    imageUrl: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-2",
    name: "Tech & Gadgets",
    slug: "tech",
    iconName: "Smartphone",
    desc: "Unboxings & setups",
    imageUrl: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-3",
    name: "Beauty & Skincare",
    slug: "beauty",
    iconName: "Sparkles",
    desc: "Clean beauty & routines",
    imageUrl: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-4",
    name: "Streetwear & Kicks",
    slug: "streetwear",
    iconName: "Flame",
    desc: "Drops & sneaker finds",
    imageUrl: "https://images.unsplash.com/photo-1552346154-21d32810aba3?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-5",
    name: "Fitness & Wellness",
    slug: "fitness",
    iconName: "Dumbbell",
    desc: "Gear & supplements",
    imageUrl: "https://images.unsplash.com/photo-1517838277536-f5f99be501cd?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-6",
    name: "Home & Desk Setup",
    slug: "home",
    iconName: "Home",
    desc: "Aesthetic spaces",
    imageUrl: "https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-7",
    name: "Coffee & Gourmet",
    slug: "food",
    iconName: "Coffee",
    desc: "Brews, roasts & snacks",
    imageUrl: "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-8",
    name: "Gaming & Setup",
    slug: "gaming",
    iconName: "Gamepad2",
    desc: "Peripherals & chairs",
    imageUrl: "https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-9",
    name: "Travel & Everyday Gear",
    slug: "travel",
    iconName: "Compass",
    desc: "Bags, EDC & cameras",
    imageUrl: "https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-10",
    name: "Watches & Accessories",
    slug: "accessories",
    iconName: "Watch",
    desc: "Jewelry & timepieces",
    imageUrl: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-11",
    name: "Art, Stationery & Prints",
    slug: "stationery",
    iconName: "Palette",
    desc: "Creative tools & journals",
    imageUrl: "https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-12",
    name: "Health & Self-Care",
    slug: "health",
    iconName: "Heart",
    desc: "Sleep, scents & vitamins",
    imageUrl: "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=600&auto=format&fit=crop&q=80",
  },
];

function CategoryIcon({ name = "Sparkles" }: { name?: string }) {
  switch (name) {
    case "Shirt":
      return <Shirt size={16} />;
    case "Smartphone":
      return <Smartphone size={16} />;
    case "Sparkles":
      return <Sparkles size={16} />;
    case "Flame":
      return <Flame size={16} />;
    case "Dumbbell":
      return <Dumbbell size={16} />;
    case "Home":
      return <Home size={16} />;
    case "Coffee":
      return <Coffee size={16} />;
    case "Gamepad2":
      return <Gamepad2 size={16} />;
    case "Compass":
      return <Compass size={16} />;
    case "Watch":
      return <Watch size={16} />;
    case "Palette":
      return <Palette size={16} />;
    case "Heart":
      return <Heart size={16} />;
    default:
      return <Sparkles size={16} />;
  }
}

const MIN_REQUIRED = 3;

export default function InterestsStep({
  categories = DEFAULT_CATEGORIES,
  selectedSlugs,
  onToggleCategory,
  onContinue,
}: {
  categories?: CategoryItem[];
  selectedSlugs: string[];
  onToggleCategory: (slug: string) => void;
  onContinue: () => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return categories;
    const q = searchQuery.toLowerCase();
    return categories.filter(
      (c) => c.name.toLowerCase().includes(q) || (c.desc && c.desc.toLowerCase().includes(q)),
    );
  }, [categories, searchQuery]);

  const count = selectedSlugs.length;
  const isReady = count >= MIN_REQUIRED;
  const remaining = MIN_REQUIRED - count;

  const handleQuickPick = () => {
    // Pick first 3 if none selected, or fill up to 3
    const top3 = categories.slice(0, 3).map((c) => c.slug);
    top3.forEach((slug) => {
      if (!selectedSlugs.includes(slug)) {
        onToggleCategory(slug);
      }
    });
  };

  return (
    <section className="tob-screen" aria-labelledby="tob-interests-heading">
      <div>
        <h1 id="tob-interests-heading" className="tob-title">
          What sparks your curiosity?
        </h1>
        <p className="tob-subtitle">
          Choose at least {MIN_REQUIRED} topics to calibrate your video feed, creator recommendations, and deal drops.
        </p>
      </div>

      <div className="tob-interests-bar">
        <div className="tob-search-box">
          <Search size={15} className="tob-search-icon" />
          <input
            type="text"
            className="tob-search-input"
            placeholder="Search categories (e.g. Tech, Fashion, Coffee)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <button
          type="button"
          className="tob-btn-ghost"
          onClick={handleQuickPick}
          style={{ height: 40, padding: "0 12px" }}
        >
          <Sparkles size={13} style={{ color: "#ff7e54" }} />
          <span>Quick Pick Top 3</span>
        </button>
      </div>

      <div className="tob-interests-grid" role="group" aria-label="Select interests">
        {filtered.map((cat) => {
          const isSelected = selectedSlugs.includes(cat.slug);
          return (
            <button
              key={cat.id || cat.slug}
              type="button"
              className={`tob-interest-card ${isSelected ? "tob-interest-card--selected" : ""}`}
              onClick={() => onToggleCategory(cat.slug)}
              aria-pressed={isSelected}
            >
              {cat.imageUrl && (
                <>
                  <div
                    className="tob-interest-photo-bg"
                    style={{ backgroundImage: `url(${cat.imageUrl})` }}
                  />
                  <div className="tob-interest-photo-scrim" />
                </>
              )}
              <div className="tob-interest-content-wrap">
                <div className="tob-interest-icon-row">
                  <div className="tob-interest-icon">
                    <CategoryIcon name={cat.iconName} />
                  </div>
                  <div className="tob-interest-check-ring">
                    {isSelected && <Check size={11} strokeWidth={3} />}
                  </div>
                </div>
                <div>
                  <div className="tob-interest-name">{cat.name}</div>
                  {cat.desc && (
                    <div style={{ fontSize: 10.5, color: "rgba(255,255,255,0.7)", marginTop: 2 }}>
                      {cat.desc}
                    </div>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="tob-interests-footer">
        <div className={`tob-selection-pill ${isReady ? "tob-selection-pill--ready" : ""}`}>
          {isReady ? (
            <>
              <Check size={14} strokeWidth={2.5} />
              <span>{count} selected · Feed Ready</span>
            </>
          ) : (
            <span>
              {count} of {MIN_REQUIRED} selected ({remaining} more needed)
            </span>
          )}
        </div>
        <span style={{ fontSize: 11, color: "rgba(255,255,255,0.4)" }}>
          Refine anytime in Settings
        </span>
      </div>

      <button
        type="button"
        className="tob-cta"
        onClick={onContinue}
        disabled={!isReady}
      >
        <span>Continue to Identity</span>
        <ArrowRight size={16} strokeWidth={2.5} />
      </button>
    </section>
  );
}
