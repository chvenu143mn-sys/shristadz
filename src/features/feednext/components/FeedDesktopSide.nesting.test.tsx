import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FeedDesktopSide } from "./FeedDesktopSide";
import { ToastProvider } from "@/components/ui/Toast";
import type { FeedVideo } from "@/features/feed/FeedDataSource";

function videoFixture(): FeedVideo {
  return {
    id: "v1",
    title: "Test video",
    description: "desc",
    videoUrl: "https://example.com/v.m3u8",
    thumbnailUrl: "https://example.com/t.jpg",
    duration: 10,
    likeCount: 0,
    commentCount: 0,
    saveCount: 0,
    viewCount: 0,
    isLiked: false,
    isSaved: false,
    createdAt: new Date().toISOString(),
    creator: {
      id: "c1",
      username: "creator",
      name: "Creator",
      image: null,
      isVerified: false,
      followerCount: 0,
      isFollowing: false,
      displayName: "Creator",
    },
    products: [
      {
        id: "p1",
        title: "Test product",
        url: "https://amazon.in/dp/x",
        price: "999",
        mrp: "1299",
        discountPercent: "23",
        couponCode: "SAVE10",
        clickCount: 5,
        imageUrl: "",
        realImageUrl: "",
        isAffiliate: false,
        storeName: "Amazon",
        goodFor: null,
        skipIf: null,
        urlCheckedAt: null,
      },
    ],
    category: null,
  } as unknown as FeedVideo;
}

describe("FeedDesktopSide interactive nesting", () => {
  it("never nests a button inside another button (hydration-safe)", () => {
    const { container } = render(
      <ToastProvider>
        <FeedDesktopSide video={videoFixture()} onOpenProduct={vi.fn()} />
      </ToastProvider>
    );
    expect(container.querySelectorAll("button button").length).toBe(0);
    expect(container.querySelectorAll('[role="button"] button').length).toBe(0);
    expect(container.querySelectorAll('button [role="button"]').length).toBe(0);
  });

  it("exposes the product opener, coupon copy, and store CTA as real buttons", () => {
    render(
      <ToastProvider>
        <FeedDesktopSide video={videoFixture()} onOpenProduct={vi.fn()} />
      </ToastProvider>
    );
    expect(screen.getByRole("button", { name: "View product: Test product" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /copy coupon code/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View product" })).toBeInTheDocument();
  });
});
