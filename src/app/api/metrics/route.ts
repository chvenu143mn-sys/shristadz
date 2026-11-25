import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { getMetrics, resetMetrics } from "@/lib/observability";

function authorized(request: Request): boolean {
  if (process.env.OBSERVABILITY_ENABLED !== "1") return false;
  const token = process.env.OBSERVABILITY_TOKEN;
  if (!token) return false;
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = createHash("sha256").update(token).digest();
  const b = createHash("sha256").update(provided).digest();
  return timingSafeEqual(a, b);
}

function notFound() {
  return NextResponse.json({ error: { code: "NOT_FOUND", message: "Not found" } }, { status: 404 });
}

export async function GET(request: Request) {
  if (!authorized(request)) return notFound();
  return NextResponse.json(getMetrics(), { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: Request) {
  if (!authorized(request)) return notFound();
  const rl = await rateLimit({ key: `metrics:reset:${ipKey(request)}`, limit: 5, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);
  resetMetrics();
  return NextResponse.json({ ok: true });
}
