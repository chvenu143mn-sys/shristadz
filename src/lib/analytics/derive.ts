import { groupRare } from "./threshold";

export type RpcDaily = {
  day: string;
  views: number;
  watchSec: number;
  engagements: number;
  saves: number;
  shares: number;
  productOpens: number;
  storeClicks: number;
  couponCopies: number;
  follows: number;
  profileVisits: number;
};

export type RpcTopVideo = {
  videoId: string;
  title: string;
  createdAt: string;
  views: number;
  likes: number;
  saves: number;
  shares: number;
  comments: number;
  uniqueViewers: number;
  watchSec: number;
  impressions: number;
  productOpens: number;
  storeClicks: number;
  couponCopies: number;
  completionPct: number;
};

export type RpcCreatorRaw = {
  days: number;
  range: { from: string; to: string };
  totals: Record<string, number>;
  completion: {
    current: { viewers: number; completed: number; hooked?: number };
    prev: { viewers: number; completed: number };
  };
  viewers: { newViewers: number; returningViewers: number };
  target: {
    follows: number;
    profileVisits: number;
    prevFollows: number;
    prevProfileVisits: number;
  };
  daily: RpcDaily[];
  top: RpcTopVideo[];
  sources: Array<{ source: string; views: number }>;
  shareChannels: Array<{ channel: string; shares: number }>;
  categories: Array<{ name: string; views: number; storeClicks: number; watchSec: number }>;
  products: Array<{
    id: string;
    title: string;
    impressions: number;
    opens: number;
    storeClicks: number;
    couponCopies: number;
  }>;
  meta: { videosPublished: number; prevVideosPublished: number; freshness: string | null };
};

export type Delta = { now: number; prev: number; pct: number | null; dir: "up" | "down" | "flat" | "new" };
export type LabeledRow = { label: string; value: number };
export type CategoryRow = { label: string; value: number; storeClicks: number; watchSec: number };

export type Funnel = {
  views: number;
  engagements: number;
  productOpens: number;
  storeClicks: number;
  rateEngagements: number;
  rateProductOpens: number;
  rateStoreClicks: number;
};

export type AnalyticsPayload = {
  days: number;
  range: { from: string; to: string };
  totals: Record<string, number>;
  completion: RpcCreatorRaw["completion"];
  completionPct: number;
  prevCompletionPct: number;
  funnel: Funnel;
  viewers: RpcCreatorRaw["viewers"];
  target: RpcCreatorRaw["target"] & { profileToFollowRate: number };
  deltas: Record<string, Delta>;
  daily: RpcDaily[];
  top: RpcTopVideo[];
  sources: LabeledRow[];
  shareChannels: LabeledRow[];
  categories: CategoryRow[];
  products: RpcCreatorRaw["products"];
  meta: RpcCreatorRaw["meta"];
  freshness: string | null;
};

const round1 = (n: number): number => Math.round(n * 10) / 10;

const pctOf = (part: number, whole: number): number => (whole > 0 ? round1((100 * part) / whole) : 0);

function delta(now: number, prev: number): Delta {
  if (prev === 0) {
    return { now, prev, pct: now > 0 ? null : 0, dir: now > 0 ? "new" : "flat" };
  }
  const pct = round1((100 * (now - prev)) / prev);
  return { now, prev, pct, dir: pct > 0 ? "up" : pct < 0 ? "down" : "flat" };
}

/**
 * Pure derived metrics over the raw get_creator_analytics payload: rates,
 * funnel, per-KPI deltas against the previous period, and the <5 privacy
 * floor on sources/channels/categories. No I/O, fully unit-tested  -  the SQL
 * stays dumb on purpose.
 */
export function deriveAnalytics(raw: RpcCreatorRaw): AnalyticsPayload {
  const t = raw.totals;
  const g = (k: string): number => Number(t[k] ?? 0);

  const engagements = g("likes") + g("saves") + g("shares") + g("comments");
  const prevEngagements = g("prevLikes") + g("prevSaves") + g("prevShares") + g("prevComments");

  const avgWatchSec = g("uniqueViewers") > 0 ? Math.round(g("watchSec") / g("uniqueViewers")) : 0;
  const prevAvgWatchSec =
    g("prevUniqueViewers") > 0 ? Math.round(g("prevWatchSec") / g("prevUniqueViewers")) : 0;
  const productCtr = pctOf(g("storeClicks"), g("productImpressions"));
  const prevProductCtr = pctOf(g("prevStoreClicks"), g("prevProductImpressions"));
  const engagementRate = pctOf(engagements, g("views"));
  const prevEngagementRate = pctOf(prevEngagements, g("prevViews"));

  const totals: Record<string, number> = {
    ...t,
    engagements,
    prevEngagements,
    engagementRate,
    prevEngagementRate,
    avgWatchSec,
    prevAvgWatchSec,
    productCtr,
    prevProductCtr,
  };

  const completionPct = pctOf(raw.completion.current.completed, raw.completion.current.viewers);
  const prevCompletionPct = pctOf(raw.completion.prev.completed, raw.completion.prev.viewers);

  const funnel: Funnel = {
    views: g("views"),
    engagements,
    productOpens: g("productOpens"),
    storeClicks: g("storeClicks"),
    rateEngagements: pctOf(engagements, g("views")),
    rateProductOpens: pctOf(g("productOpens"), engagements),
    rateStoreClicks: pctOf(g("storeClicks"), g("productOpens")),
  };

  const target = {
    ...raw.target,
    profileToFollowRate: pctOf(raw.target.follows, raw.target.profileVisits),
  };

  const deltas: Record<string, Delta> = {
    views: delta(g("views"), g("prevViews")),
    uniqueViewers: delta(g("uniqueViewers"), g("prevUniqueViewers")),
    watchSec: delta(g("watchSec"), g("prevWatchSec")),
    avgWatchSec: delta(avgWatchSec, prevAvgWatchSec),
    completionPct: delta(completionPct, prevCompletionPct),
    engagements: delta(engagements, prevEngagements),
    engagementRate: delta(engagementRate, prevEngagementRate),
    productOpens: delta(g("productOpens"), g("prevProductOpens")),
    productImpressions: delta(g("productImpressions"), g("prevProductImpressions")),
    productCtr: delta(productCtr, prevProductCtr),
    storeClicks: delta(g("storeClicks"), g("prevStoreClicks")),
    couponCopies: delta(g("couponCopies"), g("prevCouponCopies")),
    follows: delta(raw.target.follows, raw.target.prevFollows),
    profileVisits: delta(raw.target.profileVisits, raw.target.prevProfileVisits),
    videosPublished: delta(raw.meta.videosPublished, raw.meta.prevVideosPublished),
  };

  const sources = groupRare(
    raw.sources.map((s) => ({ source: s.source, value: s.views })),
    "source",
    [],
    5
  ).map((r) => ({ label: r.label, value: r.value }));

  const shareChannels = groupRare(
    raw.shareChannels.map((c) => ({ channel: c.channel, value: c.shares })),
    "channel",
    [],
    5
  ).map((r) => ({ label: r.label, value: r.value }));

  const categories = groupRare(
    raw.categories.map((c) => ({
      name: c.name,
      value: c.views,
      storeClicks: c.storeClicks,
      watchSec: c.watchSec,
    })),
    "name",
    ["storeClicks", "watchSec"],
    5
  ).map((r) => ({ label: r.label, value: r.value, storeClicks: r.storeClicks, watchSec: r.watchSec }));

  return {
    days: raw.days,
    range: raw.range,
    totals,
    completion: raw.completion,
    completionPct,
    prevCompletionPct,
    funnel,
    viewers: raw.viewers,
    target,
    deltas,
    daily: raw.daily,
    top: raw.top,
    sources,
    shareChannels,
    categories,
    products: raw.products,
    meta: raw.meta,
    freshness: raw.meta.freshness,
  };
}
