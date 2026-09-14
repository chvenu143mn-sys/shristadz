import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProductVideo } from "./ProductVideo";
import type { ProductDetail } from "@/features/products/productDetail";

const longVideoTitle =
  "Full creator review title with a very long explanation that should be available without making the product detail video card grow by default";

const video: NonNullable<ProductDetail["video"]> = {
  id: "v1",
  title: longVideoTitle,
  thumbnailUrl: null,
  duration: 72,
  viewCount: 1200,
  likeCount: 45,
  commentCount: 8,
  category: "beauty",
  disclosure: null,
};

describe("ProductVideo", () => {
  it("collapses long video titles with an explicit expand and collapse control", () => {
    render(
      <ProductVideo
        video={video}
        creator={null}
        following={false}
        toggle={vi.fn()}
        isOwn={false}
        busy={false}
      />
    );

    const title = screen.getByText(longVideoTitle);
    expect(title).toHaveClass("pd-video-title--clamped");

    const toggle = screen.getByRole("button", { name: /show full video title/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);

    expect(title).toHaveClass("pd-video-title--expanded");
    expect(screen.getByRole("button", { name: /collapse video title/i })).toHaveAttribute("aria-expanded", "true");
  });
});
