import { describe, expect, it } from "vitest";
import { scoreVideo, SCORE_WEIGHTS } from "./score";
import type { NormalizedSignals } from "./signals";

const base = (over: Partial<NormalizedSignals> = {}): NormalizedSignals => ({
  watchTime: 0,
  completion: 0,
  saves: 0,
  shares: 0,
  likes: 0,
  productClicks: 0,
  categoryInterest: 0,
  repeatWatches: 0,
  skippedEarly: false,
  notInterested: false,
  ...over,
});

const full = (): NormalizedSignals =>
  base({
    watchTime: 1,
    completion: 1,
    saves: 1,
    shares: 1,
    likes: 1,
    productClicks: 1,
    categoryInterest: 1,
    repeatWatches: 1,
  });

const sumOfWeights = Object.values(SCORE_WEIGHTS).reduce((sum, weight) => sum + weight, 0);

describe("scoreVideo", () => {
  it("scores 0 for zero engagement", () => {
    expect(scoreVideo(base())).toBe(0);
  });

  it("computes a weighted sum of normalized signals", () => {
    expect(scoreVideo(full())).toBeCloseTo(sumOfWeights, 10);
    expect(scoreVideo(base({ saves: 1 }))).toBeCloseTo(SCORE_WEIGHTS.saves, 10);
    expect(scoreVideo(base({ completion: 1 }))).toBeCloseTo(SCORE_WEIGHTS.completion, 10);
    expect(scoreVideo(base({ watchTime: 1, likes: 1 }))).toBeCloseTo(
      SCORE_WEIGHTS.watchTime + SCORE_WEIGHTS.likes,
      10
    );
  });

  it("applies the skip-early penalty", () => {
    expect(scoreVideo(full()) - scoreVideo(base({ ...full(), skippedEarly: true }))).toBeCloseTo(0.15, 10);
  });

  it("applies the not-interested penalty", () => {
    expect(scoreVideo(full()) - scoreVideo(base({ ...full(), notInterested: true }))).toBeCloseTo(0.25, 10);
  });

  it("applies both penalties together", () => {
    expect(scoreVideo(base({ ...full(), skippedEarly: true, notInterested: true }))).toBeCloseTo(
      sumOfWeights - 0.15 - 0.25,
      10
    );
  });

  it("floors the score at 0", () => {
    expect(scoreVideo(base({ skippedEarly: true, notInterested: true }))).toBe(0);
    expect(scoreVideo(base({ completion: 0.1, skippedEarly: true, notInterested: true }))).toBe(0);
  });
});
