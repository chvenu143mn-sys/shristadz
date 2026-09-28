import { deriveAnalytics, type AnalyticsPayload, type RpcCreatorRaw } from "./derive";
import { buildInsights, type Insight } from "./insights";
import { rangeLabel, type RangeSpec } from "./range";

export type RangeMeta = { id: string; label: string; from: string; to: string; days: number };
export type FullAnalytics = AnalyticsPayload & { range: RangeMeta; insights: Insight[] };

/** Raw RPC → dashboard payload: derived metrics + range metadata + insights. */
export function buildAnalyticsPayload(raw: RpcCreatorRaw, range: RangeSpec): FullAnalytics {
  const payload = deriveAnalytics(raw);
  return {
    ...payload,
    range: {
      id: range.id,
      label: rangeLabel(range.id),
      from: new Date(range.from).toISOString(),
      to: new Date(range.to).toISOString(),
      days: range.days,
    },
    insights: buildInsights(payload),
  };
}
