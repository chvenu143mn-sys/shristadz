import { describe, it, expect } from "vitest";
import { deriveAnalytics, type RpcCreatorRaw } from "./derive";

function raw(over: Partial<RpcCreatorRaw> = {}): RpcCreatorRaw {
  return {
    days: 7,
    range: { from: "2026-09-21T00:00:00Z", to: "2026-09-28T00:00:00Z" },
    totals: {
      views: 100,
      uniqueViewers: 60,
      likes: 10,
      saves: 5,
      shares: 3,
      comments: 2,
      productOpens: 8,
      productImpressions: 40,
      storeClicks: 4,
      watchSec: 600,
      prevViews: 50,
      prevUniqueViewers: 30,
      prevLikes: 5,
      prevSaves: 2,
      prevShares: 1,
      prevComments: 1,
      prevProductOpens: 2,
      prevProductImpressions: 10,
      prevStoreClicks: 1,
      prevWatchSec: 100,
    },
    completion: {
      current: { viewers: 20, completed: 10, hooked: 15 },
      prev: { viewers: 10, completed: 3 },
    },
    viewers: { newViewers: 40, returningViewers: 20 },
    target: { follows: 6, profileVisits: 30, prevFollows: 3, prevProfileVisits: 10 },
    daily: [
      {
        day: "2026-09-27",
        views: 10,
        watchSec: 60,
        engagements: 4,
        saves: 1,
        shares: 1,
        productOpens: 2,
        storeClicks: 1,
        couponCopies: 1,
        follows: 1,
        profileVisits: 3,
      },
    ],
    top: [],
    sources: [
      { source: "feed", views: 6 },
      { source: "search", views: 4 },
    ],
    shareChannels: [{ channel: "device", shares: 7 }],
    categories: [
      { name: "Food", views: 20, storeClicks: 3, watchSec: 100 },
      { name: "Tech", views: 2, storeClicks: 1, watchSec: 5 },
    ],
    products: [],
    meta: { videosPublished: 2, prevVideosPublished: 1, freshness: "2026-09-28T10:00:00Z" },
    ...over,
  };
}

describe("deriveAnalytics rates", () => {
  it("derives engagement rate, watch average, completion and CTR", () => {
    const p = deriveAnalytics(raw());
    expect(p.totals.engagements).toBe(20); // likes+saves+shares+comments
    expect(p.totals.engagementRate).toBe(20); // 20/100
    expect(p.totals.avgWatchSec).toBe(10); // 600/60
    expect(p.completionPct).toBe(50); // 10/20
    expect(p.prevCompletionPct).toBe(30); // 3/10
    expect(p.totals.productCtr).toBe(10); // 4/40
  });

  it("never divides by zero", () => {
    const p = deriveAnalytics(
      raw({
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
        completion: {
          current: { viewers: 0, completed: 0, hooked: 0 },
          prev: { viewers: 0, completed: 0 },
        },
        target: { follows: 0, profileVisits: 0, prevFollows: 0, prevProfileVisits: 0 },
      })
    );
    expect(p.totals.engagementRate).toBe(0);
    expect(p.totals.avgWatchSec).toBe(0);
    expect(p.completionPct).toBe(0);
    expect(p.totals.productCtr).toBe(0);
    expect(p.funnel.rateEngagements).toBe(0);
    expect(p.funnel.rateProductOpens).toBe(0);
    expect(p.funnel.rateStoreClicks).toBe(0);
    expect(p.target.profileToFollowRate).toBe(0);
    expect(p.deltas.views).toEqual({ now: 0, prev: 0, pct: 0, dir: "flat" });
  });

  it("builds the funnel with step rates", () => {
    const p = deriveAnalytics(raw());
    expect(p.funnel).toEqual({
      views: 100,
      engagements: 20,
      productOpens: 8,
      storeClicks: 4,
      rateEngagements: 20, // 20 of 100 views
      rateProductOpens: 40, // 8 of 20 engagements
      rateStoreClicks: 50, // 4 of 8 opens
    });
  });

  it("computes profile → follow rate", () => {
    const p = deriveAnalytics(raw());
    expect(p.target.profileToFollowRate).toBe(20); // 6 follows / 30 visits
  });
});

describe("deriveAnalytics deltas", () => {
  it("marks growth from zero as new, never Infinity%", () => {
    const p = deriveAnalytics(raw({ totals: { ...raw().totals, prevStoreClicks: 0, storeClicks: 5 } }));
    expect(p.deltas.storeClicks).toEqual({ now: 5, prev: 0, pct: null, dir: "new" });
  });

  it("signs and rounds to one decimal", () => {
    const up = deriveAnalytics(raw({ totals: { ...raw().totals, prevViews: 60, views: 100 } }));
    expect(up.deltas.views).toEqual({ now: 100, prev: 60, pct: 66.7, dir: "up" });
    const down = deriveAnalytics(raw({ totals: { ...raw().totals, prevViews: 200, views: 100 } }));
    expect(down.deltas.views).toEqual({ now: 100, prev: 200, pct: -50, dir: "down" });
  });

  it("takes videosPublished from meta, not totals", () => {
    const p = deriveAnalytics(raw());
    expect(p.deltas.videosPublished).toEqual({ now: 2, prev: 1, pct: 100, dir: "up" });
  });

  it("deltas every KPI the dashboard shows", () => {
    const p = deriveAnalytics(raw());
    for (const key of [
      "views",
      "uniqueViewers",
      "watchSec",
      "avgWatchSec",
      "completionPct",
      "engagements",
      "engagementRate",
      "productOpens",
      "productImpressions",
      "productCtr",
      "storeClicks",
      "follows",
      "profileVisits",
      "videosPublished",
    ]) {
      expect(p.deltas[key], key).toBeDefined();
      expect(typeof p.deltas[key].dir).toBe("string");
    }
  });
});

describe("deriveAnalytics privacy floor + passthrough", () => {
  it("folds sources below 5 into Other", () => {
    const p = deriveAnalytics(raw());
    expect(p.sources).toEqual([
      { label: "feed", value: 6 },
      { label: "Other", value: 4 },
    ]);
  });

  it("folds rare categories with summed extras", () => {
    const p = deriveAnalytics(raw());
    expect(p.categories).toHaveLength(2);
    const other = p.categories.find((c) => c.label === "Other");
    expect(other).toMatchObject({ value: 2, storeClicks: 1, watchSec: 5 });
  });

  it("passes daily/top/products through untouched", () => {
    const p = deriveAnalytics(raw());
    expect(p.daily).toHaveLength(1);
    expect(p.daily[0].day).toBe("2026-09-27");
    expect(p.top).toEqual([]);
    expect(p.products).toEqual([]);
    expect(p.range).toEqual({ from: "2026-09-21T00:00:00Z", to: "2026-09-28T00:00:00Z" });
    expect(p.days).toBe(7);
    expect(p.freshness).toBe("2026-09-28T10:00:00Z");
  });

  it("exposes freshness as null when the backend had none", () => {
    const p = deriveAnalytics(
      raw({ meta: { videosPublished: 0, prevVideosPublished: 0, freshness: null } })
    );
    expect(p.freshness).toBeNull();
  });
});
