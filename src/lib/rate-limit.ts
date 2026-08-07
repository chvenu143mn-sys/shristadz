import { NextResponse } from "next/server";

const buckets = new Map<string, number[]>();

const MAX_BUCKETS = 10_000;

function trustedIpFromHeaders(headers: Headers): string {
  const real = headers.get("x-real-ip");
  if (real) return real;
  const vercel = headers.get("x-vercel-forwarded-for");
  if (vercel) {
    const first = vercel.split(",")[0]?.trim();
    if (first) return first;
  }
  const fwd = headers.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1]!;
  }
  return "unknown";
}

/** IP for rate limiting. Prefers the IP set by the trusted proxy (rightmost XFF hop), never the client-spoofable leftmost value. */
export function ipKey(request: Request): string {
  return trustedIpFromHeaders(request.headers);
}

/** Same as ipKey but for server actions where only a Headers object is available. */
export function ipKeyFromHeaders(headers: Headers): string {
  return trustedIpFromHeaders(headers);
}

/**
 * In-memory sliding-window rate limiter using a Map<string, number[]> of timestamps.
 * Fine for Vercel serverless single-instance deployments; not shared across instances
 * or cold starts. For global guarantees use a shared store (e.g. upstash).
 */
export async function rateLimit(opts: { key: string; limit: number; windowMs: number }): Promise<{ ok: boolean; retryAfterMs?: number }> {
  const now = Date.now();
  const cutoff = now - opts.windowMs;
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

  buckets.set(opts.key, [now]);
  return { ok: true };
}

/** Canonical 429 response with Retry-After, shared across all rate-limited routes. */
export function rateLimitedResponse(
  retryAfterMs: number,
  message = "Too many requests, slow down"
): NextResponse {
  return NextResponse.json(
    { error: { code: "RATE_LIMITED", message } },
    { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
  );
}

export const LOGIN = { limit: 5, windowMs: 60_000 } as const;
export const LOGIN_HOUR = { limit: 20, windowMs: 3600_000 } as const;
export const LOGIN_DAY = { limit: 100, windowMs: 86_400_000 } as const;
export const SIGNUP = { limit: 3, windowMs: 3600_000 } as const;
export const SIGNUP_DAY = { limit: 5, windowMs: 86_400_000 } as const;
export const RESET = { limit: 3, windowMs: 3600_000 } as const;
export const COMMENTS = { limit: 20, windowMs: 60_000 } as const;
export const LIKES = { limit: 60, windowMs: 60_000 } as const;
export const FOLLOWS = { limit: 30, windowMs: 60_000 } as const;
export const SAVES = { limit: 60, windowMs: 60_000 } as const;
export const UPLOAD = { limit: 5, windowMs: 3600_000 } as const;
export const REPORT = { limit: 10, windowMs: 3600_000 } as const;
export const SEARCH = { limit: 30, windowMs: 60_000 } as const;
export const SEARCH_HOUR = { limit: 300, windowMs: 3600_000 } as const;
export const ADMIN = { limit: 20, windowMs: 60_000 } as const;
