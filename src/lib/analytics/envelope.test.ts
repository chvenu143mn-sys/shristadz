import { describe, it, expect } from "vitest";
import { parseAnalyticsEnvelope } from "./envelope";
import type { FullAnalytics } from "./payload";

const payload = {
  top: [{ videoId: "v1", title: "First", views: 3, watchSec: 30, completionPct: 50 }],
  range: { id: "d30", label: "Last 30 days", from: "2026-01-01", to: "2026-01-31", days: 30 },
  daily: [],
  totals: {},
  insights: [],
} as unknown as FullAnalytics;

describe("parseAnalyticsEnvelope", () => {
  it("unwraps the { analytics } envelope the API actually returns", () => {
    expect(parseAnalyticsEnvelope({ analytics: payload })).toBe(payload);
  });

  it("rejects a flat payload (the regression that crashed AllVideos on data.top)", () => {
    expect(parseAnalyticsEnvelope(payload)).toBeNull();
  });

  it("rejects an envelope whose analytics body is malformed", () => {
    expect(parseAnalyticsEnvelope({ analytics: { range: payload.range } })).toBeNull();
    expect(parseAnalyticsEnvelope({ analytics: { top: "nope", range: payload.range } })).toBeNull();
    expect(parseAnalyticsEnvelope({ analytics: { top: [], range: {} } })).toBeNull();
  });

  it("rejects null, undefined and non-object bodies", () => {
    expect(parseAnalyticsEnvelope(null)).toBeNull();
    expect(parseAnalyticsEnvelope(undefined)).toBeNull();
    expect(parseAnalyticsEnvelope("analytics")).toBeNull();
    expect(parseAnalyticsEnvelope({})).toBeNull();
  });
});
