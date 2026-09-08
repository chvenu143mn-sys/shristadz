"use client";
import { ChevronDown } from "lucide-react";
import type { UploadCategory } from "../hooks/useCategories";

export function CategorySection({
  categories,
  loading,
  category,
  onCategoryChange,
  moreOpen,
  onToggleMore,
}: {
  categories: UploadCategory[];
  loading: boolean;
  category: string;
  onCategoryChange: (v: string) => void;
  moreOpen: boolean;
  onToggleMore: () => void;
}) {
  const selected = categories.find((c) => c.slug === category);
  const sorted = [...categories].sort((a, b) => a.name.localeCompare(b.name, "en"));
  return (
    <section className="up-section">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <h2 className="up-section-label">Category</h2>
        <button
          type="button"
          onClick={onToggleMore}
          aria-expanded={moreOpen}
          className="up-collapsibleBtn"
        >
          <span>{selected ? "Change" : "Choose"}</span>
          <ChevronDown size={16} strokeWidth={1.75} className={moreOpen ? "up-chevronRot up-chevronRot--open" : "up-chevronRot"} />
        </button>
      </div>
      {!moreOpen && (
        <p className="up-section-hint" style={{ marginTop: 6 }}>
          {selected ? selected.name : loading ? "Loading categories…" : "Choose category"}
        </p>
      )}
      {moreOpen && (
        <div style={{ marginTop: 12 }}>
          {loading ? (
            <p className="up-section-hint" style={{ margin: 0 }}>Loading categories…</p>
          ) : categories.length === 0 ? (
            <p className="up-section-hint" style={{ margin: 0 }}>No categories available right now. Try again later.</p>
          ) : (
            <div className="up-chipRow" role="radiogroup" aria-label="Category">
              {sorted.map((c) => (
                <button
                  key={c.slug}
                  type="button"
                  onClick={() => onCategoryChange(c.slug)}
                  aria-pressed={c.slug === category}
                  className={c.slug === category ? "up-chip up-chip--active" : "up-chip"}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
