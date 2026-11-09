import { describe, expect, it } from "vitest";
import { rankVideos, type VideoCandidate } from "./rank";

const video = (over: Partial<VideoCandidate> & { id: string }): VideoCandidate => ({
  score: 0,
  category: undefined,
  creatorId: "creator-1",
  createdAt: 0,
  ...over,
});

const maxConsecutiveRun = (ids: string[], categoryById: Map<string, string | undefined>): number => {
  let max = 0;
  let run = 0;
  let previous: string | undefined;
  for (const id of ids) {
    const category = categoryById.get(id);
    if (category !== undefined && category === previous) run += 1;
    else run = category !== undefined ? 1 : 0;
    max = Math.max(max, run);
    previous = category;
  }
  return max;
};

const maxInAnyWindow = (
  ids: string[],
  categoryById: Map<string, string | undefined>,
  category: string,
  windowSize: number
): number => {
  let max = 0;
  for (let start = 0; start <= Math.max(0, ids.length - windowSize); start += 1) {
    let count = 0;
    for (let i = start; i < start + windowSize && i < ids.length; i += 1) {
      if (categoryById.get(ids[i]) === category) count += 1;
    }
    max = Math.max(max, count);
  }
  return max;
};

describe("rankVideos", () => {
  it("sorts ids by score descending", () => {
    const items = [
      video({ id: "low", score: 0.1, createdAt: 1 }),
      video({ id: "mid", score: 0.5 }),
      video({ id: "high", score: 0.9, createdAt: 5 }),
      video({ id: "high2", score: 0.9, createdAt: 0 }),
    ];
    expect(rankVideos(items, { exploreRatio: 0 })).toEqual(["high", "high2", "mid", "low"]);
  });

  it("returns an empty list for no items", () => {
    expect(rankVideos([], { exploreRatio: 0 })).toEqual([]);
  });

  it("never places more than 2 consecutive videos from one category", () => {
    const items = [
      video({ id: "a1", score: 0.9, category: "A" }),
      video({ id: "a2", score: 0.8, category: "A" }),
      video({ id: "a3", score: 0.7, category: "A" }),
      video({ id: "a4", score: 0.6, category: "A" }),
      video({ id: "a5", score: 0.5, category: "A" }),
      video({ id: "b", score: 0.95, category: "B" }),
      video({ id: "c", score: 0.85, category: "C" }),
      video({ id: "d", score: 0.75, category: "D" }),
      video({ id: "e", score: 0.65, category: "E" }),
      video({ id: "f", score: 0.55, category: "F" }),
    ];
    const categoryById = new Map(items.map((item) => [item.id, item.category]));
    const result = rankVideos(items, { exploreRatio: 0 });

    expect(result).toHaveLength(10);
    expect(new Set(result)).toEqual(new Set(items.map((item) => item.id)));
    expect(maxConsecutiveRun(result, categoryById)).toBeLessThanOrEqual(2);
  });

  it("never places more than 3 videos from one category in any window of 10", () => {
    const items = [
      video({ id: "x1", score: 1.0, category: "X" }),
      video({ id: "f1", score: 0.99, category: "F1" }),
      video({ id: "x2", score: 0.98, category: "X" }),
      video({ id: "f2", score: 0.97, category: "F2" }),
      video({ id: "x3", score: 0.96, category: "X" }),
      video({ id: "f3", score: 0.95, category: "F3" }),
      video({ id: "x4", score: 0.94, category: "X" }),
      video({ id: "f4", score: 0.93, category: "F4" }),
      video({ id: "f5", score: 0.92, category: "F5" }),
      video({ id: "f6", score: 0.91, category: "F6" }),
      video({ id: "f7", score: 0.9, category: "F7" }),
      video({ id: "f8", score: 0.89, category: "F8" }),
      video({ id: "f9", score: 0.88, category: "F9" }),
    ];
    const categoryById = new Map(items.map((item) => [item.id, item.category]));
    const result = rankVideos(items, { exploreRatio: 0 });

    expect(result).toHaveLength(13);
    expect(new Set(result)).toEqual(new Set(items.map((item) => item.id)));
    expect(maxInAnyWindow(result, categoryById, "X", 10)).toBeLessThanOrEqual(3);
    expect(result.indexOf("x4")).toBeGreaterThanOrEqual(10);
  });

  it("does not constrain videos without a category", () => {
    const items = [
      video({ id: "u1", score: 1.0 }),
      video({ id: "u2", score: 0.9 }),
      video({ id: "u3", score: 0.8 }),
    ];
    expect(rankVideos(items, { exploreRatio: 0 })).toEqual(["u1", "u2", "u3"]);
  });

  it("reserves the default 10% of slots for the lowest-score items", () => {
    const items = Array.from({ length: 10 }, (_, i) =>
      video({ id: `v${i + 1}`, score: 1 - i * 0.1, category: `cat${i}` })
    );
    const result = rankVideos(items);

    expect(result).toHaveLength(10);
    expect(result).toEqual(["v1", "v2", "v3", "v4", "v5", "v6", "v7", "v8", "v9", "v10"]);
    expect(result[9]).toBe("v10");
  });

  it("reserves exploreRatio of slots for the lowest-score items", () => {
    const items = Array.from({ length: 10 }, (_, i) =>
      video({ id: `v${i + 1}`, score: 1 - i * 0.1, category: `cat${i}` })
    );
    const result = rankVideos(items, { exploreRatio: 0.5 });

    expect(result).toEqual(["v1", "v2", "v3", "v4", "v5", "v10", "v9", "v8", "v7", "v6"]);
    expect(new Set(result.slice(5))).toEqual(new Set(["v6", "v7", "v8", "v9", "v10"]));
  });

  it("parks lowest-score items in reserved tail slots even when diversity hoisted one upward", () => {
    const items = [
      video({ id: "a1", score: 0.99, category: "A" }),
      video({ id: "f1", score: 0.98, category: "F1" }),
      video({ id: "a2", score: 0.97, category: "A" }),
      video({ id: "f2", score: 0.96, category: "F2" }),
      video({ id: "a3", score: 0.95, category: "A" }),
      video({ id: "f3", score: 0.94, category: "F3" }),
      video({ id: "a4", score: 0.93, category: "A" }),
      video({ id: "f4", score: 0.92, category: "F4" }),
      video({ id: "f5", score: 0.91, category: "F5" }),
      video({ id: "v", score: 0.25, category: "V" }),
      video({ id: "z", score: 0.1, category: "Z" }),
    ];
    const result = rankVideos(items, { exploreRatio: 0.2 });

    expect(result).toEqual(["a1", "f1", "a2", "f2", "a3", "f3", "f4", "f5", "a4", "z", "v"]);
    expect(new Set(result)).toEqual(new Set(items.map((item) => item.id)));
  });

  it("treats exploreRatio above 1 as fully exploratory", () => {
    const items = Array.from({ length: 5 }, (_, i) =>
      video({ id: `v${i + 1}`, score: 1 - i * 0.1, category: `cat${i}` })
    );
    expect(rankVideos(items, { exploreRatio: 2 })).toEqual(["v5", "v4", "v3", "v2", "v1"]);
  });
});
