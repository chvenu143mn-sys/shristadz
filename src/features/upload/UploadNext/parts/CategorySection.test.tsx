import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CategorySection } from "./CategorySection";
import type { UploadCategory } from "../hooks/useCategories";

const categories: UploadCategory[] = [
  { id: "beauty", name: "Beauty", slug: "beauty", icon: null, imageUrl: "https://cdn/x/beauty.jpg" },
  { id: "tech", name: "Tech", slug: "tech", icon: null, imageUrl: null },
];

describe("CategorySection", () => {
  it("renders a compact trigger instead of the native popup", () => {
    render(
      <CategorySection
        categories={categories}
        loading={false}
        category=""
        onCategoryChange={vi.fn()}
      />
    );
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByRole("button", { name: /choose category/i })).toBeInTheDocument();
  });

  it("opens a mini menu with thumbnails and picks a category", () => {
    const onCategoryChange = vi.fn();
    const { container } = render(
      <CategorySection
        categories={categories}
        loading={false}
        category=""
        onCategoryChange={onCategoryChange}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /choose category/i }));
    expect(screen.getByRole("listbox", { name: "Category" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Beauty" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Tech" })).toBeInTheDocument();
    expect(container.querySelectorAll("img.up-cat-thumb").length).toBe(1);

    fireEvent.click(screen.getByRole("option", { name: "Tech" }));
    expect(onCategoryChange).toHaveBeenCalledWith("tech");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("reflects the selected category on the trigger", () => {
    render(
      <CategorySection
        categories={categories}
        loading={false}
        category="beauty"
        onCategoryChange={vi.fn()}
      />
    );
    expect(screen.getByRole("button", { name: /beauty/i })).toBeInTheDocument();
  });

  it("closes the menu on Escape", () => {
    render(
      <CategorySection
        categories={categories}
        loading={false}
        category=""
        onCategoryChange={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /choose category/i }));
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("button", { name: /choose category/i }), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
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
