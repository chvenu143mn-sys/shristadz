import { describe, it, expect } from "vitest";
import { analyticsToCsv, csvEscape } from "./csv";
import { deriveAnalytics, type RpcCreatorRaw } from "./derive";

function raw(): RpcCreatorRaw {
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
    completion: { current: { viewers: 20, completed: 10 }, prev: { viewers: 10, completed: 3 } },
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
        couponCopies: 3,
        follows: 1,
        profileVisits: 3,
      },
    ],
    top: [
      {
        videoId: "aaaaaaaa-0000-4000-8000-000000000001",
        title: 'My "quoted", video',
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
        couponCopies: 1,
        completionPct: 70,
      },
    ],
    sources: [{ source: "feed", views: 100 }],
    shareChannels: [],
    categories: [],
    products: [],
    meta: { videosPublished: 1, prevVideosPublished: 1, freshness: "2026-09-28T10:00:00Z" },
  };
}

describe("csvEscape", () => {
  it("passes plain values through", () => {
    expect(csvEscape("feed")).toBe("feed");
    expect(csvEscape(42)).toBe("42");
  });

  it("quotes commas, quotes and newlines", () => {
    expect(csvEscape("a,b")).toBe('"a,b"');
    expect(csvEscape('say "hi"')).toBe('"say ""hi"""');
    expect(csvEscape("line1\nline2")).toBe('"line1\nline2"');
  });

  it("neutralises spreadsheet formulas in text cells", () => {
    expect(csvEscape('=HYPERLINK("https://evil")')).toBe('"\'=HYPERLINK(""https://evil"")"');
    expect(csvEscape("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(csvEscape("-1+1")).toBe("'-1+1");
    expect(csvEscape("@SUM(A1)")).toBe("'@SUM(A1)");
    // Numeric cells stay numeric so sums keep working.
    expect(csvEscape(-42)).toBe("-42");
  });
});

describe("analyticsToCsv", () => {
  const csv = analyticsToCsv(deriveAnalytics(raw()));

  it("has a header row, totals with previous period, daily and top sections", () => {
    expect(csv).toContain("Getnayi analytics");
    expect(csv).toContain("metric,value,previous period");
    expect(csv).toContain("views,100,50");
    expect(csv).toContain("watchSec,600,100");
    expect(csv).toContain("day,views,watchSec,engagements");
    expect(csv).toContain("2026-09-27,10,60,4");
    expect(csv).toContain("video,views,likes,saves");
  });

  it("escapes hostile titles correctly", () => {
    expect(csv).toContain('"My ""quoted"", video"');
  });

  it("ends with a newline-joined row structure (no trailing garbage)", () => {
    const lines = csv.split("\n");
    expect(lines.length).toBeGreaterThan(5);
    expect(csv.endsWith("\n")).toBe(false);
  });
});
