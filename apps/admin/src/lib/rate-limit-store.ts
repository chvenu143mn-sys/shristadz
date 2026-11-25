import { getRedisRestConfig, redis, RedisREST } from "./redis";

export type RateLimitResult = { ok: boolean; retryAfterMs?: number };

export interface RateLimitStore {
  consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
  peek(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
}

const DEFAULT_MAX_BUCKETS = 10_000;
const envMaxBuckets = Number.parseInt(process.env.RATE_LIMIT_MAX_BUCKETS ?? "", 10);
const MAX_BUCKETS = Number.isInteger(envMaxBuckets) && envMaxBuckets > 0 ? envMaxBuckets : DEFAULT_MAX_BUCKETS;

let evictionWarned = false;

/** Sliding-window store backed by an in-memory Map. Matches the original rateLimit() behavior exactly. */
export class MemoryStore implements RateLimitStore {
  private readonly buckets = new Map<string, number[]>();

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const now = Date.now();
    const cutoff = now - windowMs;
    const entries = this.buckets.get(key);

    if (entries) {
      const fresh = entries.filter((ts) => ts > cutoff);
      if (fresh.length >= limit) {
        fresh.push(now);
        this.buckets.set(key, fresh);
        return { ok: false, retryAfterMs: fresh[0] + windowMs - now };
      }
      fresh.push(now);
      this.buckets.set(key, fresh);
      return { ok: true };
    }

    if (this.buckets.size >= MAX_BUCKETS) {
      if (!evictionWarned) {
        evictionWarned = true;
        console.warn(
          `[rate-limit] MemoryStore hit the ${MAX_BUCKETS}-bucket cap; evicting oldest buckets. ` +
            `Set UPSTASH_REDIS_REST_URL/TOKEN for shared limits, or raise RATE_LIMIT_MAX_BUCKETS.`
        );
      }
      let oldestKey: string | undefined;
      let oldestTs = Infinity;
      for (const [k, v] of this.buckets) {
        const latest = v[v.length - 1] ?? Infinity;
        if (latest < oldestTs) {
          oldestTs = latest;
          oldestKey = k;
        }
      }
      if (oldestKey !== undefined) this.buckets.delete(oldestKey);
    }

    this.buckets.set(key, [now]);
    return { ok: true };
  }

  async peek(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const now = Date.now();
    const cutoff = now - windowMs;
    const entries = this.buckets.get(key) ?? [];
    const fresh = entries.filter((ts) => ts > cutoff);
    if (fresh.length >= limit) {
      return { ok: false, retryAfterMs: fresh[0] + windowMs - now };
    }
    return { ok: true };
  }
}

/**
 * Fixed-window store over the shared Redis REST client (Upstash REST / Vercel
 * KV REST). Bucket key: rl:{bucketStart}:{key}. Falls back to memory when the
 * client is unavailable or unconfigured.
 */
export class RedisRESTStore implements RateLimitStore {
  private readonly memoryFallback = new MemoryStore();
  private readonly client: RedisREST;

  constructor(url?: string, token?: string) {
    this.client = url !== undefined && token !== undefined ? new RedisREST(url, token) : redis;
  }

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    try {
      const now = Date.now();
      const bucketStart = Math.floor(now / windowMs) * windowMs;
      const bucketEnd = bucketStart + windowMs;
      const bucketKey = `rl:${bucketStart}:${key}`;
      const ttlSeconds = Math.max(1, Math.ceil((bucketEnd - now) / 1000));

      const results = await this.client.pipeline([
        ["INCR", bucketKey],
        ["TTL", bucketKey],
      ]);
      const count = Number(results[0]);

      if (Number(results[1]) === -1) {
        await this.client.pipeline([["EXPIRE", bucketKey, String(ttlSeconds), "NX"]]);
      }

      if (count > limit) {
        return { ok: false, retryAfterMs: bucketEnd - now };
      }
      return { ok: true };
    } catch (err) {
      console.error("[rate-limit] Upstash unavailable, using in-memory fallback:", err);
      return this.memoryFallback.consume(key, limit, windowMs);
    }
  }

  async peek(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    try {
      const now = Date.now();
      const bucketStart = Math.floor(now / windowMs) * windowMs;
      const bucketKey = `rl:${bucketStart}:${key}`;
      const results = await this.client.pipeline([["GET", bucketKey]]);
      const count = Number(results[0] ?? 0);
      if (count >= limit) {
        return { ok: false, retryAfterMs: bucketStart + windowMs - now };
      }
      return { ok: true };
    } catch (err) {
      console.error("[rate-limit] Upstash unavailable, using in-memory fallback:", err);
      return this.memoryFallback.peek(key, limit, windowMs);
    }
  }
}

let backendLogged = false;

// MEDIUM-1 fix: in production, an in-memory rate limiter means limits are NOT
// enforced globally across serverless instances — an abuse vector. Surface it
// loudly (error log + one-shot ops webhook) instead of a single info/warn line.
function alertMemoryFallback(): void {
  const message =
    "[rate-limit] CRITICAL: UPSTASH_REDIS_REST_URL/TOKEN unset — falling back to per-process " +
    "in-memory rate limiting. Limits will NOT hold across serverless instances or cold starts.";
  if (process.env.NODE_ENV !== "production") {
    console.warn(`${message} (dev: this warning is expected without Upstash)`);
    return;
  }
  console.error(message);
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return;
  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: `🔴 *rate_limit_fallback*\n${message}`,
    }),
    signal: AbortSignal.timeout(3000),
  }).catch(() => {});
}

export function createRateLimitStore(): RateLimitStore {
  const { url, token } = getRedisRestConfig();
  if (process.env.PERF_TEST_MODE === "1" && (url || token)) {
    console.warn("[rate-limit] PERF_TEST_MODE: shared Redis disabled for this test process");
    return new MemoryStore();
  }
  if (url && token) {
    if (!backendLogged) {
      backendLogged = true;
      console.info("[rate-limit] backend: redis-rest");
    }
    return new RedisRESTStore();
  }
  if (!backendLogged) {
    backendLogged = true;
    alertMemoryFallback();
  }
  return new MemoryStore();
}
