import { getConsentState } from "@/lib/consent-client";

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

const pending = new Map<string, VitalPayload>();
const FIRST_ONLY = new Set<string>(["TTFB", "FCP"]);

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

function enabled(): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    process.env.NEXT_PUBLIC_VITALS_DEBUG === "1"
  );
}

export function reportWebVital(metric: VitalMetric): void {
  const payload = buildPayload(metric);

  if (!enabled()) {
    console.debug("[vital]", payload);
    return;
  }

  if (FIRST_ONLY.has(payload.name) && pending.has(payload.name)) return;
  pending.set(payload.name, payload);
}

export function flushVitals(): void {
  if (pending.size === 0) return;

  const body = JSON.stringify([...pending.values()]);
  pending.clear();

  if (getConsentState("ANALYTICS") !== "granted") return;
  if (typeof navigator === "undefined") return;

  if (typeof navigator.sendBeacon === "function") {
    const blob = new Blob([body], { type: "application/json" });
    if (navigator.sendBeacon("/api/vitals", blob)) return;
  }

  void fetch("/api/vitals", {
    keepalive: true,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    signal: AbortSignal.timeout(5_000),
  }).catch(() => {});
}
