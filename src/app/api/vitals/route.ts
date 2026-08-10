export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { NextResponse } from "next/server";

type VitalRating = "good" | "needs-improvement" | "poor";

interface VitalPayload {
  name?: unknown;
  value?: unknown;
  rating?: unknown;
  page?: unknown;
  [key: string]: unknown;
}

const CORE_WARN_NAMES = new Set(["INP", "LCP", "CLS"]);

export async function POST(request: Request): Promise<Response> {
  const ip = ipKey(request);
  const rl = await rateLimit({ key: `vitals:${ip}`, limit: 30, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  let payload: VitalPayload;
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null) {
      return Response.json({ ok: false }, { status: 400 });
    }
    payload = body as VitalPayload;
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }

  const name = typeof payload.name === "string" ? payload.name : "unknown";
  const rating: VitalRating =
    payload.rating === "good" ||
    payload.rating === "needs-improvement" ||
    payload.rating === "poor"
      ? payload.rating
      : "good";

  const record = JSON.stringify({
    scope: "web-vital",
    name,
    value: payload.value,
    rating,
    page: payload.page,
  });

  if (CORE_WARN_NAMES.has(name) && rating !== "good") {
    console.warn(record);
  } else {
    console.log(record);
  }

  return new Response(null, { status: 204 });
}
