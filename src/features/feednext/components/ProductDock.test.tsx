import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProductDock } from "./ProductDock";
import { ToastProvider } from "@/components/ui/Toast";
import type { FeedVideo } from "@/features/feed/FeedDataSource";

const fetchMock = vi.fn(async () => ({
  ok: true,
  json: async () => ({ clickCount: 128 }),
}));

beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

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
        title: "A very long product title that fills the dock card",
        url: "https://amazon.in/dp/x",
        price: "18999",
        mrp: "24999",
        discountPercent: "24",
        couponCode: "EXTRAOFF",
        clickCount: 5,
        imageUrl: "",
        realImageUrl: "",
        isAffiliate: false,
        storeName: "A very long store name that overflows",
        goodFor: null,
        skipIf: null,
        urlCheckedAt: null,
      },
    ],
    category: null,
  } as unknown as FeedVideo;
}

describe("ProductDock store clicks count", () => {
  it("shows the store clicks count without opening the product sheet", async () => {
    render(
      <ToastProvider>
        <ProductDock video={videoFixture()} active onOpen={vi.fn()} />
      </ToastProvider>
    );
    expect(await screen.findByText(/store clicks/)).toBeInTheDocument();
  });

  it("keeps the store clicks count outside the sideways facts lane so it is never scrolled out of view", async () => {
    const { container } = render(
      <ToastProvider>
        <ProductDock video={videoFixture()} active onOpen={vi.fn()} />
      </ToastProvider>
    );
    await screen.findByText(/store clicks/);
    expect(container.querySelectorAll(".fn-product-facts .fn-product-clicks").length).toBe(0);
    expect(container.querySelectorAll(".fn-product-meta > .fn-product-clicks").length).toBe(1);
  });
});
