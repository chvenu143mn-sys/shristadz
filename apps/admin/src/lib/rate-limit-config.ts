/**
 * Admin panel rate-limit configuration.
 *
 * The route inventory and hardcoded defaults live in the shared
 * `rate-limit-registry.ts` (byte-identical with the main app's copy). This
 * module adapts that registry to the admin panel's historical exports:
 *
 *   - `ADMIN_RATE_LIMITS` is a key → default spec map (one entry per key).
 *     Enforcement uses the registry's method-aware default, not this map.
 *   - `ROUTE_DEFINITIONS` is the method-aware inventory used by the console.
 *   - `routeKeyFromPath` resolves a concrete request path + method to its key.
 *
 * Duplicate keys removed in this revision:
 *   - `users-plan` (shadowed by `users`; POST now uses `users-plan-grant`)
 *   - `legal-versions` (shadowed by `legal-id-versions`)
 *   - `auth` and `gate` (pages, not API routes)
 */

import type { RateLimitSpec } from "./rate-limit";
import {
  ADMIN_ROUTE_SPECS,
  ROUTE_DEFINITIONS as SHARED_ROUTE_DEFINITIONS,
  definitionsForKey,
  findDefinition,
  matchRoute,
  methodsForPattern,
  routeKeyFromPattern,
  type AdminRateLimitKey,
  type RouteAuth,
  type RouteCategory,
  type RouteDefinition as SharedRouteDefinition,
} from "./rate-limit-registry";

export type { AdminRateLimitKey, RouteAuth, RouteCategory };
export { methodsForPattern, routeKeyFromPattern };

export type RouteDefinition = {
  key: AdminRateLimitKey;
  pattern: string;
  method: string;
  category: RouteCategory;
  auth: RouteAuth;
  notes: string | null;
};

const ADMIN_DEFINITIONS: SharedRouteDefinition[] = SHARED_ROUTE_DEFINITIONS.filter(
  (d) => d.app === "admin"
);

/**
 * Compatibility map: one spec per key. The FIRST definition for a key wins,
 * which is the read/default method for keys shared by several methods. The
 * policy loader resolves the exact method from the registry, so this map is
 * informational for legacy callers and tests only.
 */
export const ADMIN_RATE_LIMITS = (() => {
  const out = {} as Record<AdminRateLimitKey, RateLimitSpec>;
  for (const definition of ADMIN_DEFINITIONS) {
    const key = definition.key as AdminRateLimitKey;
    if (out[key]) continue;
    out[key] = { limit: definition.default.limit, windowMs: definition.default.windowMs };
  }
  return out;
})();

export const ROUTE_DEFINITIONS: RouteDefinition[] = ADMIN_DEFINITIONS.map((d) => ({
  key: d.key as AdminRateLimitKey,
  pattern: d.pattern,
  method: d.method,
  category: d.category,
  auth: d.auth,
  notes: d.notes,
}));

/**
 * Resolve a route path to its rate-limit key.
 *
 * With `method`, matching is exact (HEAD falls back to GET). Without it, the
 * function probes the methods an admin route can expose and returns the first
 * match, preserving the old signature for callers that only need a key.
 */
export function routeKeyFromPath(
  pathname: string,
  method?: string
): AdminRateLimitKey | undefined {
  if (method) {
    const match = matchRoute("admin", pathname, method);
    return match?.definition.key as AdminRateLimitKey | undefined;
  }
  for (const candidate of ["GET", "POST", "PATCH", "DELETE", "PUT"]) {
    const match = matchRoute("admin", pathname, candidate);
    if (match) return match.definition.key as AdminRateLimitKey;
  }
  return undefined;
}

/** All methods declared for a route key (used by the editor). */
export function methodsForKey(key: AdminRateLimitKey): string[] {
  return definitionsForKey("admin", key).map((d) => d.method);
}

/** The pattern a key belongs to. */
export function patternForKey(key: AdminRateLimitKey): string | undefined {
  return findDefinition("admin", key, "GET")?.pattern ??
    definitionsForKey("admin", key)[0]?.pattern;
}

/**
 * Preset limit specs for the UI. These populate the editor with sensible
 * starting values but do NOT conceal the actual enforced policy — the admin
 * always sees and edits the concrete numbers.
 */
export const ROUTE_PRESETS = {
  read: { limit: 60, windowSeconds: 60, scope: "admin" as const, category: "read" as const },
  write: { limit: 20, windowSeconds: 60, scope: "admin" as const, category: "write" as const },
  expensive: { limit: 30, windowSeconds: 60, scope: "admin" as const, category: "expensive" as const },
  auth: { limit: 10, windowSeconds: 60, scope: "ip" as const, category: "auth" as const },
  sensitive: { limit: 5, windowSeconds: 60, scope: "user" as const, category: "sensitive" as const },
  destructive: { limit: 3, windowSeconds: 60, scope: "admin" as const, category: "destructive" as const },
  webhook: { limit: 100, windowSeconds: 60, scope: "ip" as const, category: "webhook" as const },
} as const;

export type PresetKey = keyof typeof ROUTE_PRESETS;

/** Guard used by the admin API to reject unknown keys early. */
export function isAdminRateLimitKey(value: string): value is AdminRateLimitKey {
  return ADMIN_ROUTE_SPECS.some(
    (spec) =>
      (spec.key ?? routeKeyFromPattern(spec.pattern)) === value
  );
}
