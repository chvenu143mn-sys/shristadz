export type RateLimitResult = { ok: boolean; retryAfterMs?: number };

export interface RateLimitStore {
  consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
}

const MAX_BUCKETS = 10_000;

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
}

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

export function createRateLimitStore(): RateLimitStore {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (url && token) return new RedisRESTStore(url, token);
  // Same CRITICAL-surface rule as the main app: in production an in-memory
  // limiter is per-process only, so admin login/API limits won't hold across
  // serverless instances. Error + one-shot ops webhook instead of silence.
  if (process.env.NODE_ENV === "production") {
    console.error(
      "[rate-limit] CRITICAL: UPSTASH_REDIS_REST_URL/TOKEN unset — admin rate limits fall back " +
        "to per-process memory and will NOT hold across serverless instances or cold starts."
    );
    const alertUrl = process.env.ALERT_WEBHOOK_URL;
    if (alertUrl) {
      fetch(alertUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: "🔴 *rate_limit_fallback (admin)*\nUPSTASH_REDIS_REST_URL/TOKEN unset — admin rate limits are per-process only.",
        }),
        signal: AbortSignal.timeout(3000),
      }).catch(() => {});
    }
  } else {
    console.warn(
      "[rate-limit] WARNING: using in-memory MemoryStore rate limiter. Limits are per-process, not shared across instances or cold starts."
    );
  }
  return new MemoryStore();
}
