import { NextResponse } from "next/server";

function isValidIp(ip: string): boolean {
  return /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(ip) || /^[0-9a-f:]+$/i.test(ip);
}

function trustedIpFromHeaders(headers: Headers): string {
  const real = headers.get("x-real-ip");
  if (real && isValidIp(real)) return real;
  const vercel = headers.get("x-vercel-forwarded-for");
  if (vercel) {
    const first = vercel.split(",")[0]?.trim();
    if (first && isValidIp(first)) return first;
  }
  const fwd = headers.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd.split(",").map((p) => p.trim()).filter(Boolean).filter(isValidIp);
    if (parts.length > 0) return parts[parts.length - 1]!;
  }
  return "unknown";
}

export function ipKey(request: Request): string {
  return trustedIpFromHeaders(request.headers);
}

const WINDOW_MS = 60_000;
const LIMIT = 120;
const MAX_BUCKETS = 5000;

const buckets = new Map<string, number[]>();

export async function rateLimit(opts: {
  key: string;
  limit: number;
  windowMs: number;
}): Promise<{ ok: boolean; retryAfterMs?: number }> {
  const now = Date.now();
  const cutoff = now - opts.windowMs;

  if (buckets.size >= MAX_BUCKETS) {
    let oldestKey: string | undefined;
    let oldestTs = Infinity;
    for (const [k, v] of buckets) {
      const latest = v[v.length - 1] ?? Infinity;
      if (latest < oldestTs) {
        oldestTs = latest;
        oldestKey = k;
      }
    }
    if (oldestKey !== undefined) buckets.delete(oldestKey);
  }

  const entries = buckets.get(opts.key);
  if (entries) {
    const fresh = entries.filter((ts) => ts > cutoff);
    if (fresh.length >= opts.limit) {
      fresh.push(now);
      buckets.set(opts.key, fresh);
      return { ok: false, retryAfterMs: fresh[0] + opts.windowMs - now };
    }
    fresh.push(now);
    buckets.set(opts.key, fresh);
    return { ok: true };
  }

  buckets.set(opts.key, [now]);
  return { ok: true };
}

export function rateLimitedResponse(
  retryAfterMs: number,
  message = "Too many requests, slow down"
): NextResponse {
  return NextResponse.json(
    { error: { code: "RATE_LIMITED", message } },
    { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
  );
}