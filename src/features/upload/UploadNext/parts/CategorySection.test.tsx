import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CategorySection } from "./CategorySection";
import type { UploadCategory } from "../hooks/useCategories";

const categories: UploadCategory[] = [
  { id: "beauty", name: "Beauty", slug: "beauty", icon: null },
  { id: "tech", name: "Tech", slug: "tech", icon: null },
];

describe("CategorySection", () => {
  it("renders categories as a dropdown", () => {
    render(
      <CategorySection
        categories={categories}
        loading={false}
        category=""
        onCategoryChange={vi.fn()}
      />
    );
    const dropdown = screen.getByRole("combobox", { name: /category/i });
    expect(dropdown).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Beauty" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Tech" })).toBeInTheDocument();
  });

  it("notifies when the shopper picks a category", () => {
    const onCategoryChange = vi.fn();
    render(
      <CategorySection
        categories={categories}
        loading={false}
        category=""
        onCategoryChange={onCategoryChange}
      />
    );
    fireEvent.change(screen.getByRole("combobox", { name: /category/i }), {
      target: { value: "tech" },
    });
    expect(onCategoryChange).toHaveBeenCalledWith("tech");
  });

  it("reflects the selected category", () => {
    render(
      <CategorySection
        categories={categories}
        loading={false}
        category="beauty"
        onCategoryChange={vi.fn()}
      />
    );
    expect(screen.getByRole("combobox", { name: /category/i })).toHaveValue("beauty");
  });

  it("handles loading and empty states", () => {
    const { unmount } = render(
      <CategorySection categories={[]} loading category="" onCategoryChange={vi.fn()} />
    );
    expect(screen.getByText(/loading categories/i)).toBeInTheDocument();
    unmount();
    render(
      <CategorySection categories={[]} loading={false} category="" onCategoryChange={vi.fn()} />
    );
    expect(screen.getByText(/no categories available/i)).toBeInTheDocument();
  });
});
