export type EngagementSignals = {
  watchSeconds: number;
  durationSeconds: number;
  completionRate: number;
  likes: number;
  shares: number;
  saves: number;
  productClicks: number;
  repeatWatches: number;
  categoryMatch: number;
  skippedEarly: boolean;
  notInterested: boolean;
};

export type NormalizedSignals = {
  watchTime: number;
  completion: number;
  saves: number;
  shares: number;
  likes: number;
  productClicks: number;
  categoryInterest: number;
  repeatWatches: number;
  skippedEarly: boolean;
  notInterested: boolean;
};

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const softCap = (count: number): number => {
  const capped = Math.max(0, count);
  return capped / (capped + 10);
};

export function normalizeSignals(s: EngagementSignals): NormalizedSignals {
  const watchTime = s.durationSeconds > 0 ? Math.min(1, s.watchSeconds / s.durationSeconds) : 0;
  return {
    watchTime: clamp01(watchTime),
    completion: clamp01(s.completionRate),
    saves: softCap(s.saves),
    shares: softCap(s.shares),
    likes: softCap(s.likes),
    productClicks: softCap(s.productClicks),
    categoryInterest: clamp01(s.categoryMatch),
    repeatWatches: softCap(s.repeatWatches),
    skippedEarly: s.skippedEarly,
    notInterested: s.notInterested,
  };
}
