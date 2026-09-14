"use client";
import { Select } from "@/components/ui/Select";
import type { UploadCategory } from "../hooks/useCategories";

export function CategorySection({
  categories,
  loading,
  category,
  onCategoryChange,
}: {
  categories: UploadCategory[];
  loading: boolean;
  category: string;
  onCategoryChange: (v: string) => void;
}) {
  const sorted = [...categories].sort((a, b) => a.name.localeCompare(b.name, "en"));
  return (
    <section className="up-section">
      <h2 className="up-section-label">Category</h2>
      <p className="up-section-hint">Pick the closest match — it helps shoppers find your review.</p>
      {loading ? (
        <p className="up-section-hint" style={{ margin: 0 }}>Loading categories…</p>
      ) : categories.length === 0 ? (
        <p className="up-section-hint" style={{ margin: 0 }}>No categories available right now. Try again later.</p>
      ) : (
        <Select
          aria-label="Category"
          name="category"
          value={category}
          onChange={(e) => onCategoryChange(e.target.value)}
        >
          <option value="">Choose category</option>
          {sorted.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </Select>
      )}
    </section>
  );
}
