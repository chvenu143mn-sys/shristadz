export type RateLimitResult = { ok: boolean; retryAfterMs?: number };

export interface RateLimitStore {
  consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
  peek(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
}

// Reads the REST config inline instead of importing `lib/redis.ts`. This module
// is byte-identical in `src/lib/` and `apps/admin/src/lib/` (DEBT-003  -  one
// shared body, enforced by `npm run verify:lib-fork`), so it must not depend on
// a sibling module that only exists in the main app's tree. The three-line env
// read is deliberately duplicated from `lib/redis.ts` for that reason.
function redisRestConfig(): { url: string; token: string } {
  return {
    url: process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL ?? "",
    token: process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN ?? "",
  };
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
 * Fixed-window store over the Redis REST protocol (Upstash REST / Vercel KV REST),
 * plain fetch(), no npm packages. Bucket key: rl:{bucketStart}:{key}.
 */
export class RedisRESTStore implements RateLimitStore {
  private readonly memoryFallback = new MemoryStore();

  constructor(
    private readonly url: string,
    private readonly token: string
  ) {}

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    try {
      const now = Date.now();
      const bucketStart = Math.floor(now / windowMs) * windowMs;
      const bucketEnd = bucketStart + windowMs;
      const bucketKey = `rl:${bucketStart}:${key}`;
      const ttlSeconds = Math.max(1, Math.ceil((bucketEnd - now) / 1000));

      const [[countRaw], [ttlRaw]] = await this.pipeline([
        ["INCR", bucketKey],
        ["TTL", bucketKey],
      ]);
      const count = Number(countRaw);

      if (Number(ttlRaw) === -1) {
        await this.pipeline([["EXPIRE", bucketKey, String(ttlSeconds), "NX"]]);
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
      const res = await fetch(`${this.url}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([["GET", bucketKey]]),
        signal: AbortSignal.timeout(2500),
      });
      if (!res.ok) throw new Error(`Redis REST pipeline failed: ${res.status}`);
      const data = (await res.json()) as Array<{ result: unknown }>;
      const count = Number(data[0]?.result ?? 0);
      if (count >= limit) {
        return { ok: false, retryAfterMs: bucketStart + windowMs - now };
      }
      return { ok: true };
    } catch (err) {
      console.error("[rate-limit] Upstash unavailable, using in-memory fallback:", err);
      return this.memoryFallback.peek(key, limit, windowMs);
    }
  }

  private async pipeline(commands: string[][]): Promise<Array<[unknown]>> {
    const res = await fetch(`${this.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Redis REST pipeline failed: ${res.status} ${detail.slice(0, 300)}`);
    }
    const data = (await res.json()) as Array<{ result: unknown }>;
    return data.map((d) => [d.result]);
  }
}

/** Picks the store once at module load. Redis only when REST env vars are present. */
let backendLogged = false;

// MEDIUM-1 fix: in production, an in-memory rate limiter means limits are NOT
// enforced globally across serverless instances  -  an abuse vector. Surface it
// loudly (error log + one-shot ops webhook) instead of a single info/warn line.
function alertMemoryFallback(): void {
  const message =
    "[rate-limit] CRITICAL: UPSTASH_REDIS_REST_URL/TOKEN unset  -  falling back to per-process " +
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
  const { url, token } = redisRestConfig();
  if (url && token) {
    if (!backendLogged) {
      backendLogged = true;
      console.info("[rate-limit] backend: redis-rest");
    }
    return new RedisRESTStore(url, token);
  }
  if (!backendLogged) {
    backendLogged = true;
    alertMemoryFallback();
  }
  return new MemoryStore();
}
