import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type VitalRating = "good" | "needs-improvement" | "poor";

interface VitalPayload {
  name?: unknown;
  value?: unknown;
  rating?: unknown;
  page?: unknown;
  [key: string]: unknown;
}

const MAX_BODY_BYTES = 8 * 1024;
const MAX_ITEMS = 20;
const CORE_WARN_NAMES = new Set(["INP", "LCP", "CLS"]);

// Caller-controlled strings land in server stdout / log aggregation, where a
// newline or ANSI escape forges extra "web-vital" lines or rewrites a viewer.
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;

function clean(value: unknown, max: number): string {
  return (typeof value === "string" ? value : "")
    .replace(CONTROL_CHARS, "")
    .trim()
    .slice(0, max);
}

function record(payload: VitalPayload): void {
  const name = clean(payload.name, 32) || "unknown";
  const page = clean(payload.page, 300);
  const value = typeof payload.value === "number" && Number.isFinite(payload.value)
    ? Math.round(payload.value * 1000) / 1000
    : null;
  const rating: VitalRating =
    payload.rating === "good" ||
    payload.rating === "needs-improvement" ||
    payload.rating === "poor"
      ? payload.rating
      : "good";

  const line = JSON.stringify({
    scope: "web-vital",
    name,
    value,
    rating,
    page,
  });

  if (CORE_WARN_NAMES.has(name) && rating !== "good") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export async function POST(request: Request): Promise<Response> {
  // Log-forging sink guard (SEC-014): the only prior ceiling was the proxy's
  // 300/min per IP, shared with every other route. Keyed on the same non-
  // spoofable ipKey the rest of the API uses.
  const rl = await rateLimit({ key: `vitals:ip:${ipKey(request)}`, limit: 10, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) {
      return Response.json({ ok: false }, { status: 413 });
    }
    body = JSON.parse(text);
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }

  const items = Array.isArray(body)
    ? body
    : typeof body === "object" && body !== null
      ? [body]
      : null;
  if (!items) return Response.json({ ok: false }, { status: 400 });

  for (const item of items.slice(0, MAX_ITEMS)) {
    if (typeof item !== "object" || item === null) continue;
    record(item as VitalPayload);
  }

  return new Response(null, { status: 204 });
}
