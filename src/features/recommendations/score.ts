import type { NormalizedSignals } from "./signals";

export const SCORE_WEIGHTS = {
  watchTime: 0.25,
  completion: 0.2,
  saves: 0.15,
  shares: 0.1,
  likes: 0.1,
  productClicks: 0.1,
  categoryInterest: 0.1,
  repeatWatches: 0.05,
} as const;

export const SKIP_EARLY_PENALTY = 0.15;
export const NOT_INTERESTED_PENALTY = 0.25;

export function scoreVideo(s: NormalizedSignals): number {
  const weighted =
    s.watchTime * SCORE_WEIGHTS.watchTime +
    s.completion * SCORE_WEIGHTS.completion +
    s.saves * SCORE_WEIGHTS.saves +
    s.shares * SCORE_WEIGHTS.shares +
    s.likes * SCORE_WEIGHTS.likes +
    s.productClicks * SCORE_WEIGHTS.productClicks +
    s.categoryInterest * SCORE_WEIGHTS.categoryInterest +
    s.repeatWatches * SCORE_WEIGHTS.repeatWatches;

  const penalized =
    weighted - (s.skippedEarly ? SKIP_EARLY_PENALTY : 0) - (s.notInterested ? NOT_INTERESTED_PENALTY : 0);

  return Math.max(0, penalized);
}
