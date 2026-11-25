type RedisValue = string | null;

export function getRedisRestConfig(): { url: string; token: string } {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL ?? "";
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN ?? "";
  if (
    process.env.PERF_TEST_MODE === "1" &&
    url &&
    !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/i.test(url)
  ) {
    throw new Error("[perf] refusing non-loopback Redis in PERF_TEST_MODE");
  }
  return { url, token };
}

const REDIS_TIMEOUT_MS = 2000;

/** Timeout/abort failures from Upstash are expected during an outage; they
 *  should never spam request logs (the callers already degrade gracefully). */
function isExpectedRedisUnavailable(err: unknown): boolean {
  if (!err) return false;
  const e = err as { name?: string; code?: string };
  return e.name === "TimeoutError" || e.name === "AbortError" || e.code === "ABORT_ERR";
}

export class RedisREST {
  private url: string;
  private token: string;
  private enabled: boolean;

  constructor(url?: string, token?: string) {
    const cfg = url !== undefined && token !== undefined ? { url, token } : getRedisRestConfig();
    this.url = cfg.url;
    this.token = cfg.token;
    this.enabled = Boolean(this.url && this.token);
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  async pipeline(commands: (string | number)[][]): Promise<any[]> {
    if (!this.enabled) throw new Error("Redis not configured");
    const res = await fetch(`${this.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Redis pipeline ${res.status}`);
    const data = (await res.json()) as Array<{ result: unknown }>;
    return data.map((d) => d.result);
  }

  async get(key: string): Promise<RedisValue> {
    if (!this.enabled) return null;
    try {
      const [val] = await this.pipeline([["GET", key]]);
      return (val as string) ?? null;
    } catch {
      return null;
    }
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (!this.enabled) return;
    try {
      const cmd: (string | number)[] = ["SET", key, value];
      if (ttlSeconds) cmd.push("EX", String(ttlSeconds));
      await this.pipeline([cmd]);
    } catch (err) {
      if (!isExpectedRedisUnavailable(err)) {
        console.error("[redis] set failed:", key, err);
      }
    }
  }

  /** SET key value EX ttl NX — true when this call won the key (single-use claim). */
  async setNX(key: string, value: string, ttlSeconds?: number): Promise<boolean> {
    if (!this.enabled) return false;
    try {
      const cmd: (string | number)[] = ["SET", key, value, "EX", String(ttlSeconds)];
      if (ttlSeconds) cmd.push("NX");
      const [result] = await this.pipeline([cmd]);
      return result === "OK";
    } catch {
      return false;
    }
  }

  /** GETDEL — atomic read-and-delete for single-use tokens. */
  async getDel(key: string): Promise<RedisValue> {
    if (!this.enabled) return null;
    try {
      const [val] = await this.pipeline([["GETDEL", key]]);
      return (val as string) ?? null;
    } catch {
      return null;
    }
  }

  async del(key: string): Promise<void> {
    if (!this.enabled) return;
    try {
      await this.pipeline([["DEL", key]]);
    } catch (err) {
      console.error("[redis] del failed:", key, err);
    }
  }

  async incr(key: string, ttlSeconds?: number): Promise<number | null> {
    if (!this.enabled) return null;
    try {
      const cmds: (string | number)[][] = [["INCR", key]];
      if (ttlSeconds) cmds.push(["EXPIRE", key, String(ttlSeconds), "NX"]);
      const [count] = await this.pipeline(cmds);
      if (ttlSeconds && cmds.length > 1) {
        // TTL set via second command if needed
      }
      return Number(count);
    } catch {
      return null;
    }
  }

  async mget(keys: string[]): Promise<(string | null)[]> {
    if (!this.enabled || keys.length === 0) return keys.map(() => null);
    try {
      const cmds = keys.map((k) => ["GET", k] as (string | number)[]);
      const res = await this.pipeline(cmds);
      return res.map((v) => (v as string) ?? null);
    } catch {
      return keys.map(() => null);
    }
  }
}

export const redis = new RedisREST();

/**
 * Redis GET with a hard deadline.
 *
 * The shared-cache lookups in the request path (maintenance mode, rate-limit
 * policy) must never be able to add more than a few hundred milliseconds to a
 * request. `redis.get` alone waits out the full 2s REST timeout when the
 * store is unreachable, which would turn an outage into a 2s tax on every
 * request - worse than the miss it was meant to avoid.
 */
export async function redisGetFast(key: string, ms = 250): Promise<string | null> {
  if (!redis.isEnabled()) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      redis.get(key),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Redis SET with a hard deadline.
 *
 * Fire-and-forget cache writes (maintenance-mode marker, etc.) must never be
 * able to hold a 2s REST timeout in the background during an Upstash outage.
 * Like `redisGetFast`, this races the write against a short deadline so the
 * request path pays at most `ms` even when the store is unreachable.
 */
export async function redisSetFast(
  key: string,
  value: string,
  ttlSeconds?: number,
  ms = 250
): Promise<void> {
  if (!redis.isEnabled()) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      redis.set(key, value, ttlSeconds),
      new Promise<void>((resolve) => {
        timer = setTimeout(() => resolve(), ms);
      }),
    ]);
  } catch {
    // best-effort cache write — never surfaced to the request path
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const inflight = new Map<string, Promise<unknown>>();

export async function cachedJson<T>(
  key: string,
  ttlSeconds: number,
  fn: () => Promise<T>
): Promise<T> {
  if (!redis.isEnabled()) return fn();
  const hit = await redis.get(key);
  if (hit) {
    try {
      return JSON.parse(hit) as T;
    } catch (err) {
      // A cache entry that will not parse is a silent cache-miss forever - 
      // log it so a poisoned key is findable.
      console.error("[redis] cachedJson parse failed:", key, err);
    }
  }
  // Single-flight: concurrent misses for the same key share one DB fetch
  // (prevents cache-stampede dogpiles on hot keys at expiry).
  let pending = inflight.get(key) as Promise<T> | undefined;
  if (!pending) {
    pending = (async () => {
      const fresh = await fn();
      // fire-and-forget set
      redis.set(key, JSON.stringify(fresh), ttlSeconds).catch(() => {});
      return fresh;
    })();
    inflight.set(key, pending);
    pending.finally(() => inflight.delete(key)).catch(() => {});
  }
  return pending;
}

function fnv1a32Hex(input: string, seed: number): string {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function cacheKey(prefix: string, parts: Record<string, unknown>): string {
  const sorted = Object.keys(parts)
    .sort()
    .map((k) => `${k}=${String(parts[k] ?? "")}`)
    .join("&");
  return `${prefix}:${fnv1a32Hex(sorted, 0x811c9dc5)}${fnv1a32Hex(sorted, 0x01000193)}`;
}
