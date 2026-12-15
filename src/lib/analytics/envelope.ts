import type { FullAnalytics } from "./payload";

/**
 * `/api/creator/analytics` answers `{ analytics: FullAnalytics }`, not a flat
 * payload. Reading `top`/`range` off the envelope crashed the videos tab, so
 * unwrap here and reject anything that is not the expected shape.
 */
export function parseAnalyticsEnvelope(body: unknown): FullAnalytics | null {
  if (!body || typeof body !== "object") return null;
  const analytics = (body as { analytics?: unknown }).analytics;
  if (!analytics || typeof analytics !== "object") return null;
  const candidate = analytics as Partial<FullAnalytics>;
  if (!Array.isArray(candidate.top)) return null;
  if (!candidate.range || typeof candidate.range !== "object") return null;
  if (typeof candidate.range.label !== "string" || typeof candidate.range.days !== "number") return null;
  return candidate as FullAnalytics;
}
