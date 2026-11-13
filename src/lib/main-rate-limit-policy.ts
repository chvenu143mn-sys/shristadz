/**
 * Main-app runtime rate-limit policy loader.
 *
 * The hardcoded defaults live in `rate-limit-registry.ts`. This module adds
 * the optional DB override stored in `main_rate_limit_policies`, read through
 * Supabase's REST endpoint (the middleware runs on the Node runtime and already
 * uses the same service-role REST read for maintenance mode).
 *
 * Resolution order:
 *   1. Dev-only `RATE_LIMIT_DEV_OVERRIDES` (never active in production).
 *   2. Enabled DB row for (route_key, method), then (route_key, "*").
 *   3. Registry default for the route + method.
 *
 * Failure behaviour: a DB outage falls back to the registry default. It never
 * removes protection and never blocks a request that the baseline would allow.
 */

import type { RateLimitEnforcement } from "./rate-limit";
import { effectiveMethod, findDefinition, type RateLimitScope } from "./rate-limit-registry";
import { redis, redisGetFast } from "./redis";

const CACHE_TTL_MS = 30_000;
const FAILURE_CACHE_TTL_MS = 5_000;
const FETCH_TIMEOUT_MS = 2_000;

/**
 * Shared (cross-instance) cache key prefix. The module-level Map below is
 * per VERCEL INSTANCE, so on a cold or low-traffic instance every API request
 * paid a Supabase round trip to resolve a policy that another instance had
 * already resolved. Redis is shared by every instance, so the same lookup
 * costs one fast REST GET instead of a database read on the critical path.
 */
const REDIS_KEY_PREFIX = "main-rate-limit-policy:";
const REDIS_TTL_SECONDS = 30;


export type MainPolicyRow = {
  route_key: string;
  method: string;
  enabled: boolean;
  limit_count: number;
  window_seconds: number;
  scope: string;
  category: string;
  notes: string | null;
  updated_by: string | null;
  updated_at: string | null;
};

type CacheEntry = {
  policy: RateLimitEnforcement | null;
  source: "db" | "default" | "dev";
  expiresAt: number;
};

const cache = new Map<string, CacheEntry>();

function cacheKey(routeKey: string, method: string): string {
  return `${routeKey}:${method.toUpperCase()}`;
}

function supabaseConfig(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return { url: url.replace(/\/$/, ""), key };
}

function validScope(value: unknown): value is RateLimitScope {
  return value === "ip" || value === "user" || value === "admin" || value === "global";
}

function toPolicy(row: MainPolicyRow): RateLimitEnforcement | null {
  if (!row.enabled) return null;
  if (!Number.isFinite(row.limit_count) || row.limit_count <= 0) return null;
  if (!Number.isFinite(row.window_seconds) || row.window_seconds <= 0) return null;
  return {
    limit: Math.floor(row.limit_count),
    windowMs: Math.floor(row.window_seconds) * 1000,
    scope: validScope(row.scope) ? row.scope : "ip",
  };
}

function defaultPolicy(routeKey: string, method: string): RateLimitEnforcement | null {
  const definition = findDefinition("main", routeKey, method);
  if (!definition) return null;
  return {
    limit: definition.default.limit,
    windowMs: definition.default.windowMs,
    scope: definition.default.scope,
  };
}

/**
 * Local/E2E only. Guarded on both NODE_ENV and VERCEL_ENV so a production
 * deployment can never read it, even if the variable is left behind in a
 * Vercel environment group.
 *
 * Shape: { "routeKey:METHOD": { limit, windowMs, scope } }
 */
function devOverride(routeKey: string, method: string): RateLimitEnforcement | null {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") return null;
  const raw = process.env.RATE_LIMIT_DEV_OVERRIDES;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const value = parsed[`${routeKey}:${method.toUpperCase()}`] ?? parsed[`${routeKey}:*`];
    if (!value || typeof value !== "object") return null;
    const v = value as { limit?: unknown; windowMs?: unknown; scope?: unknown };
    if (typeof v.limit !== "number" || v.limit <= 0) return null;
    if (typeof v.windowMs !== "number" || v.windowMs <= 0) return null;
    return {
      limit: Math.floor(v.limit),
      windowMs: Math.floor(v.windowMs),
      scope: validScope(v.scope) ? v.scope : "ip",
    };
  } catch {
    return null;
  }
}

/** Fetch every policy row for one route key in a single REST request. */
async function fetchRows(routeKey: string): Promise<MainPolicyRow[]> {
  const config = supabaseConfig();
  if (!config) return [];
  const query = new URLSearchParams({
    select: "route_key,method,enabled,limit_count,window_seconds,scope,category,notes,updated_by,updated_at",
    route_key: `eq.${routeKey}`,
  });
  const res = await fetch(`${config.url}/rest/v1/main_rate_limit_policies?${query.toString()}`, {
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      Accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`main_rate_limit_policies read failed: ${res.status}`);
  }
  const rows = (await res.json()) as unknown;
  return Array.isArray(rows) ? (rows as MainPolicyRow[]) : [];
}

/**
 * Resolve the effective policy for a main-app route.
 * Returns null only when the registry has no definition for the route.
 */
export async function resolveMainPolicy(
  routeKey: string,
  method: string
): Promise<RateLimitEnforcement | null> {
  const upper = effectiveMethod(method);
  const key = cacheKey(routeKey, upper);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.policy;

  const dev = devOverride(routeKey, upper);
  if (dev) {
    cache.set(key, { policy: dev, source: "dev", expiresAt: Date.now() + CACHE_TTL_MS });
    return dev;
  }

  // Shared cache BEFORE the database read (see REDIS_KEY_PREFIX).
  const redisKey = `${REDIS_KEY_PREFIX}${routeKey}:${upper}`;
  const shared = await redisGetFast(redisKey);
  if (shared) {
    try {
      const parsed = JSON.parse(shared) as { policy?: unknown; source?: unknown };
      const policy = (parsed.policy ?? null) as RateLimitEnforcement | null;
      const source = parsed.source === "db" || parsed.source === "default" ? parsed.source : "db";
      cache.set(key, { policy, source, expiresAt: Date.now() + CACHE_TTL_MS });
      return policy;
    } catch {
      // A poisoned shared entry is a silent cache-miss forever - fall through
      // to the database read so the request still gets a policy.
      console.error("[main-rate-limit] shared policy parse failed:", routeKey, upper);
    }
  }

  let rows: MainPolicyRow[];
  try {
    rows = await fetchRows(routeKey);
  } catch (err) {
    console.error(
      "[main-rate-limit] policy read failed, using registry default:",
      err instanceof Error ? err.message : String(err)
    );
    const fallback = defaultPolicy(routeKey, upper);
    cache.set(key, {
      policy: fallback,
      source: "default",
      expiresAt: Date.now() + FAILURE_CACHE_TTL_MS,
    });
    return fallback;
  }

  const exact = rows.find((r) => r.method.toUpperCase() === upper);
  const wildcard = rows.find((r) => r.method === "*");
  const row = exact ?? wildcard;
  const fromDb = row ? toPolicy(row) : null;
  const policy = fromDb ?? defaultPolicy(routeKey, upper);
  cache.set(key, {
    policy,
    source: fromDb ? "db" : "default",
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
  // Publish to the shared cache so the NEXT instance to serve this route
  // answers from Redis instead of the database.
  void redis.set(redisKey, JSON.stringify({ policy, source: fromDb ? "db" : "default" }), REDIS_TTL_SECONDS);
  return policy;
}

/** Invalidate one route/method, one route, or the whole cache. */
export function invalidateMainPolicyCache(routeKey?: string, method?: string): void {
  if (!routeKey) {
    cache.clear();
    return;
  }
  if (method) {
    cache.delete(cacheKey(routeKey, method));
    if (method === "*") {
      for (const key of cache.keys()) {
        if (key.startsWith(`${routeKey}:`)) cache.delete(key);
      }
    }
    return;
  }
  for (const key of cache.keys()) {
    if (key.startsWith(`${routeKey}:`)) cache.delete(key);
  }
}

/** Test-only visibility into the cache source. */
export function mainPolicyCacheSource(routeKey: string, method: string): CacheEntry["source"] | null {
  return cache.get(cacheKey(routeKey, method))?.source ?? null;
}
