"use client";

import { useState } from "react";
import {
  Check,
  Sparkles,
  Shirt,
  Cpu,
  Flame,
  Dumbbell,
  Coffee,
  Gamepad2,
  Compass,
  Home,
  Tag,
  Heart,
  Scissors,
} from "lucide-react";

export type CategoryOption = { id: string; name: string; slug: string; imageUrl: string | null };

const MIN_CATEGORIES = 3;

const CATEGORY_ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  fashion: Shirt,
  tech: Cpu,
  beauty: Sparkles,
  streetwear: Flame,
  fitness: Dumbbell,
  food: Coffee,
  gaming: Gamepad2,
  travel: Compass,
  home: Home,
  skincare: Sparkles,
  makeup: Heart,
  haircare: Scissors,
};

export default function InterestsScreen({
  categories,
  selected,
  onToggle,
  onContinue,
}: {
  categories: CategoryOption[];
  selected: string[];
  onToggle: (slug: string) => void;
  onContinue: () => void;
}) {
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const canContinue = selected.length >= MIN_CATEGORIES;

  return (
    <section className="au-onbScreen" data-testid="ob-interests">
      <div className="au-onbHead">
        <h1 className="au-onbTitle">What do you love?</h1>
        <p className="au-onbSub">Pick at least {MIN_CATEGORIES} - your feed is tuned to these.</p>
      </div>
      <div className="au-onbGrid">
        {categories.map((c) => {
          const isSel = selected.includes(c.slug);
          const showImg = !broken[c.slug] && c.imageUrl;
          const IconComponent = CATEGORY_ICONS[c.slug.toLowerCase()] || Tag;

          return (
            <button
              key={c.id}
              type="button"
              className={isSel ? "au-onbTile au-onbTile--sel" : "au-onbTile"}
              aria-pressed={isSel}
              onClick={() => onToggle(c.slug)}
            >
              {showImg ? (
                <img
                  className="au-onbTileImg"
                  src={c.imageUrl ?? undefined}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  onError={() => setBroken((b) => ({ ...b, [c.slug]: true }))}
                />
              ) : null}
              <span className="au-onbTileScrim" aria-hidden="true" />

              {/* Custom category vector icon */}
              <span className="au-onbTileIconBadge" aria-hidden="true">
                <IconComponent size={14} />
              </span>

              <span className="au-onbTileLabel">{c.name}</span>
              {isSel ? (
                <span className="au-onbTileCheck" aria-hidden="true">
                  <Check size={10} strokeWidth={3} />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div className="au-onbFootMeta">
        <span>
          {selected.length} selected · min {MIN_CATEGORIES}
        </span>
        <span>Shapes your feed</span>
      </div>
      <button type="button" className="au-onbCta" onClick={onContinue} disabled={!canContinue}>
        Continue
      </button>
    </section>
  );
}
