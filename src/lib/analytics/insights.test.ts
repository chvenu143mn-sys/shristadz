import { describe, it, expect } from "vitest";
import { buildInsights, type Insight } from "./insights";
import { deriveAnalytics, type AnalyticsPayload, type RpcCreatorRaw } from "./derive";

function raw(over: Partial<RpcCreatorRaw> = {}): RpcCreatorRaw {
  return {
    days: 7,
    range: { from: "2026-09-21T00:00:00Z", to: "2026-09-28T00:00:00Z" },
    totals: {
      views: 100,
      uniqueViewers: 60,
      likes: 10,
      saves: 6,
      shares: 3,
      comments: 2,
      productOpens: 8,
      productImpressions: 40,
      storeClicks: 12,
      watchSec: 600,
      prevViews: 80,
      prevUniqueViewers: 50,
      prevLikes: 8,
      prevSaves: 4,
      prevShares: 2,
      prevComments: 2,
      prevProductOpens: 6,
      prevProductImpressions: 30,
      prevStoreClicks: 6,
      prevWatchSec: 500,
    },
    completion: {
      current: { viewers: 20, completed: 14, hooked: 18 },
      prev: { viewers: 20, completed: 6 },
    },
    viewers: { newViewers: 40, returningViewers: 20 },
    target: { follows: 6, profileVisits: 30, prevFollows: 3, prevProfileVisits: 10 },
    daily: [],
    top: [
      {
        videoId: "aaaaaaaa-0000-4000-8000-000000000001",
        title: "Latest video",
        createdAt: "2026-09-27T10:00:00Z",
        views: 50,
        likes: 5,
        saves: 8,
        shares: 2,
        comments: 1,
        uniqueViewers: 30,
        watchSec: 300,
        impressions: 20,
        productOpens: 4,
        storeClicks: 2,
        couponCopies: 2,
        completionPct: 70,
      },
      {
        videoId: "aaaaaaaa-0000-4000-8000-000000000002",
        title: "Older A",
        createdAt: "2026-09-24T10:00:00Z",
        views: 30,
        likes: 3,
        saves: 2,
        shares: 1,
        comments: 0,
        uniqueViewers: 20,
        watchSec: 200,
        impressions: 10,
        productOpens: 2,
        storeClicks: 1,
        couponCopies: 1,
        completionPct: 50,
      },
      {
        videoId: "aaaaaaaa-0000-4000-8000-000000000003",
        title: "Older B",
        createdAt: "2026-09-22T10:00:00Z",
        views: 20,
        likes: 2,
        saves: 2,
        shares: 0,
        comments: 1,
        uniqueViewers: 15,
        watchSec: 100,
        impressions: 10,
        productOpens: 2,
        storeClicks: 1,
        couponCopies: 0,
        completionPct: 40,
      },
    ],
    sources: [{ source: "feed", views: 100 }],
    shareChannels: [],
    categories: [
      { name: "Food", views: 40, storeClicks: 8, watchSec: 200 },
      { name: "Travel", views: 35, storeClicks: 1, watchSec: 180 },
      { name: "DIY", views: 25, storeClicks: 3, watchSec: 120 },
    ],
    products: [],
    meta: { videosPublished: 3, prevVideosPublished: 1, freshness: "2026-09-28T10:00:00Z" },
    ...over,
  };
}

const payload = (over: Partial<RpcCreatorRaw> = {}): AnalyticsPayload => deriveAnalytics(raw(over));
const idOf = (list: Insight[]): string[] => list.map((i) => i.id);

describe("buildInsights", () => {
  it("fires the saves rule when the newest video beats the mean by >=1.3x", () => {
    const out = buildInsights(payload());
    const r1 = out.find((i) => i.id === "top-video-saves");
    expect(r1).toBeDefined();
    expect(r1?.tone).toBe("up");
    expect(r1?.body).toContain("Latest video");
  });

  it("stays silent on saves when the newest video is within the 1.3x/0.7x band", () => {
    const t = raw().top;
    t[0].saves = 2; // others mean = 2.0 → ratio 1.0 → inside the band
    const out = buildInsights(payload({ top: t }));
    expect(idOf(out)).not.toContain("top-video-saves");
  });

  it("skips the saves rule when there are fewer than 3 videos", () => {
    const t = raw().top.slice(0, 1);
    const out = buildInsights(payload({ top: t }));
    expect(idOf(out)).not.toContain("top-video-saves");
  });

  it("reports product-click movement only past the 10% threshold", () => {
    const out = buildInsights(payload()); // 12 vs 6 = +100%
    const r2 = out.find((i) => i.id === "product-clicks");
    expect(r2?.tone).toBe("up");
    expect(r2?.body).toContain("+100%");

    const below = buildInsights(
      payload({ totals: { ...raw().totals, storeClicks: 21, prevStoreClicks: 20 } })
    );
    expect(idOf(below)).not.toContain("product-clicks"); // +5% → inside the band

    const flat = buildInsights(
      payload({ totals: { ...raw().totals, storeClicks: 6, prevStoreClicks: 6 } })
    );
    expect(idOf(flat)).not.toContain("product-clicks"); // 0% → silent
  });

  it("stays quiet on product clicks below the 5-event floor", () => {
    const out = buildInsights(
      payload({ totals: { ...raw().totals, storeClicks: 2, prevStoreClicks: 4 } })
    );
    expect(idOf(out)).not.toContain("product-clicks");
  });

  it("fires completion shift only with >=5 viewers in both windows, >=10 points", () => {
    const out = buildInsights(payload()); // 70% vs 30% = +40 points
    expect(out.find((i) => i.id === "completion-shift")?.tone).toBe("up");

    const thin = buildInsights(
      payload({
        completion: { current: { viewers: 4, completed: 4 }, prev: { viewers: 4, completed: 0 } },
      })
    );
    expect(idOf(thin)).not.toContain("completion-shift"); // too few viewers

    const barely = buildInsights(
      payload({
        completion: { current: { viewers: 20, completed: 11 }, prev: { viewers: 20, completed: 10 } },
      })
    );
    expect(idOf(barely)).not.toContain("completion-shift"); // 55% vs 50% = +5 points
  });

  it("names the best category when >=2 categories have >=10 views", () => {
    const out = buildInsights(payload());
    const r4 = out.find((i) => i.id === "best-category");
    expect(r4?.title).toContain("Food");
  });

  it("needs >=2 viable categories", () => {
    const out = buildInsights(
      payload({
        categories: [
          { name: "Food", views: 40, storeClicks: 8, watchSec: 200 },
          { name: "Rare", views: 3, storeClicks: 0, watchSec: 5 },
        ],
      })
    );
    expect(idOf(out)).not.toContain("best-category");
  });

  it("returns [] for an empty period", () => {
    const out = buildInsights(
      payload({
        totals: {
          views: 0,
          uniqueViewers: 0,
          likes: 0,
          saves: 0,
          shares: 0,
          comments: 0,
          productOpens: 0,
          productImpressions: 0,
          storeClicks: 0,
          watchSec: 0,
          prevViews: 0,
          prevUniqueViewers: 0,
          prevLikes: 0,
          prevSaves: 0,
          prevShares: 0,
          prevComments: 0,
          prevProductOpens: 0,
          prevProductImpressions: 0,
          prevStoreClicks: 0,
          prevWatchSec: 0,
        },
        completion: { current: { viewers: 0, completed: 0 }, prev: { viewers: 0, completed: 0 } },
        top: [],
        categories: [],
      })
    );
    expect(out).toEqual([]);
  });
});
