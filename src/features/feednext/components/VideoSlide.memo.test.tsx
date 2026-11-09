import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { areSlidePropsEqual, type VideoSlideProps } from "./VideoSlide";
import { ProductDock } from "./ProductDock";
import { ToastProvider } from "@/lib/ui/Toast";
import type { FeedVideo } from "@/types/feed";

function baseProps(): VideoSlideProps {
  const noop = () => {};
  return {
    video: { id: "v1" } as VideoSlideProps["video"],
    index: 2,
    active: true,
    shouldMountVideo: true,
    geometry: {} as VideoSlideProps["geometry"],
    soundOn: false,
    viewerId: null,
    videoState: { liked: false, likeCount: 10, saved: false, saveCount: 3, commentCount: 5 },
    creatorState: { following: false, followerCount: 100 },
    authState: "ANONYMOUS",
    onLike: noop,
    onSave: noop,
    onShare: noop,
    onToggleSound: noop,
    onToggleFollow: noop,
    onOpenComments: noop,
    onOpenProduct: noop,
    onReport: noop,
    onAutoplayBlocked: noop,
  };
}

describe("areSlidePropsEqual", () => {
  it("bails out when only function identities change (fresh closures, fresh state objects)", () => {
    const video = { id: "v1" } as VideoSlideProps["video"];
    const geometry = {} as VideoSlideProps["geometry"];
    const prev: VideoSlideProps = { ...baseProps(), video, geometry };
    const next: VideoSlideProps = {
      ...baseProps(),
      video,
      geometry,
      videoState: { ...prev.videoState },
      creatorState: { ...prev.creatorState },
    };
    expect(areSlidePropsEqual(prev, next)).toBe(true);
  });

  it("re-renders when the slide becomes active or inactive", () => {
    const prev = baseProps();
    expect(areSlidePropsEqual(prev, { ...baseProps(), active: false })).toBe(false);
  });

  it("re-renders when mount window membership flips", () => {
    const prev = baseProps();
    expect(areSlidePropsEqual(prev, { ...baseProps(), shouldMountVideo: false })).toBe(false);
  });

  it("re-renders when preheat flips", () => {
    const prev = { ...baseProps(), preheat: false };
    expect(areSlidePropsEqual(prev, { ...prev, preheat: true })).toBe(false);
  });

  it("re-renders on like/save/comment count changes", () => {
    const prev = baseProps();
    expect(areSlidePropsEqual(prev, { ...baseProps(), videoState: { ...prev.videoState, liked: true, likeCount: 11 } })).toBe(false);
    expect(areSlidePropsEqual(prev, { ...baseProps(), videoState: { ...prev.videoState, saved: true } })).toBe(false);
    expect(areSlidePropsEqual(prev, { ...baseProps(), videoState: { ...prev.videoState, commentCount: 6 } })).toBe(false);
  });

  it("re-renders on follow changes", () => {
    const prev = baseProps();
    expect(areSlidePropsEqual(prev, { ...baseProps(), creatorState: { ...prev.creatorState, following: true } })).toBe(false);
    expect(areSlidePropsEqual(prev, { ...baseProps(), creatorState: { ...prev.creatorState, followerCount: 101 } })).toBe(false);
  });

  it("re-renders when auth state changes so action closures never go stale", () => {
    const prev = baseProps();
    expect(areSlidePropsEqual(prev, { ...baseProps(), authState: "AUTHENTICATED" })).toBe(false);
  });

  it("re-renders on video, geometry, sound, viewer, or index identity changes", () => {
    const prev = baseProps();
    expect(areSlidePropsEqual(prev, { ...baseProps(), video: { id: "v1" } as VideoSlideProps["video"] })).toBe(false);
    expect(areSlidePropsEqual(prev, { ...baseProps(), geometry: {} as VideoSlideProps["geometry"] })).toBe(false);
    expect(areSlidePropsEqual(prev, { ...baseProps(), soundOn: true })).toBe(false);
    expect(areSlidePropsEqual(prev, { ...baseProps(), viewerId: "u1" })).toBe(false);
    expect(areSlidePropsEqual(prev, { ...baseProps(), index: 3 })).toBe(false);
  });
});

function dockFixture(): FeedVideo {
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
        couponCode: "EXTRAOFF",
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

describe("ProductDock semantics", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => ({ clickCount: 5 }) })) as unknown as typeof fetch
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function renderDock(onOpen = vi.fn()) {
    return render(
      <ToastProvider>
        <ProductDock video={dockFixture()} active onOpen={onOpen} />
      </ToastProvider>
    );
  }

  it("has no button nested inside role=button", async () => {
    const { container } = renderDock();
    await screen.findByText(/store clicks/);
    expect(container.querySelectorAll('[role="button"] button').length).toBe(0);
    expect(container.querySelectorAll("button button").length).toBe(0);
    expect(container.querySelectorAll('button [role="button"]').length).toBe(0);
  });

  it("exposes Shop as a real button that opens the product", async () => {
    const onOpen = vi.fn();
    renderDock(onOpen);
    await screen.findByText(/store clicks/);
    fireEvent.click(screen.getByRole("button", { name: /^shop/i }));
    expect(onOpen).toHaveBeenCalledWith("p1");
  });

  it("card-body taps reach the Shop button (stretched-link covers the card)", () => {
    // happy-dom has no hit-testing, so the ::after stretch layer cannot be
    // clicked directly. Pin its geometry in the stylesheet instead: the
    // layer must cover the whole card, anchored to the positioned card, with
    // the coupon stacked above it. The Shop-click test above closes the chain.
    const css = readFileSync(join(process.cwd(), "src/features/feednext/feednext.css"), "utf8");
    const ctaAfter = css.match(/\.fn-product-cta::after\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(ctaAfter).toMatch(/inset\s*:\s*0\s*;/);
    expect(css).toMatch(/\.fn-product-card\s*\{[^}]*position\s*:\s*relative\s*;/);
    expect(css).toMatch(/\.fn-product-card \.ui-coupon\s*\{[^}]*z-index\s*:\s*var\(--z-overlay\)\s*;/);
  });

  it("coupon tap does NOT open the product sheet", async () => {
    const onOpen = vi.fn();
    renderDock(onOpen);
    await screen.findByText(/store clicks/);
    fireEvent.click(screen.getByRole("button", { name: /copy coupon code/i }));
    await screen.findByText(/copied|copy this code manually/i);
    expect(onOpen).not.toHaveBeenCalled();
  });
});
