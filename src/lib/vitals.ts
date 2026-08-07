export type VitalRating = "good" | "needs-improvement" | "poor";

export interface VitalMetric {
  name: "CLS" | "FCP" | "INP" | "LCP" | "TTFB" | (string & {});
  value: number;
  rating: VitalRating;
  delta: number;
  id: string;
  navigationType: string;
}

export interface VitalPayload extends VitalMetric {
  page: string;
  ts: number;
}

const reported = new Set<string>();

export function buildPayload(metric: VitalMetric): VitalPayload {
  return {
    name: metric.name,
    value: metric.value,
    id: metric.id,
    rating: metric.rating,
    delta: metric.delta,
    navigationType: metric.navigationType,
    page: typeof location !== "undefined" ? location.pathname : "",
    ts: Date.now(),
  };
}

export function reportWebVital(metric: VitalMetric): void {
  const key = `${metric.name}:${metric.id}`;
  if (reported.has(key)) return;
  reported.add(key);

  const payload = buildPayload(metric);
  const enabled =
    process.env.NODE_ENV === "production" ||
    process.env.NEXT_PUBLIC_VITALS_DEBUG === "1";

  if (!enabled) {
    console.debug("[vital]", payload);
    return;
  }

  const body = JSON.stringify(payload);
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.sendBeacon === "function"
  ) {
    const blob = new Blob([body], { type: "application/json" });
    const ok = navigator.sendBeacon("/api/vitals", blob);
    if (ok) return;
  }

  void fetch("/api/vitals", {
    keepalive: true,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  }).catch(() => {});
}
