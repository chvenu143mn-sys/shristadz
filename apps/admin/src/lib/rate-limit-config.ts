/**
 * Admin panel rate-limit configuration.
 *
 * The route inventory and hardcoded defaults live in the shared
 * `rate-limit-registry.ts` (byte-identical with the main app's copy). This
 * module adapts that registry to the admin panel:
 *
 *   - `ROUTE_DEFINITIONS` is the method-aware inventory used by the console.
 *   - `routeKeyFromPath` resolves a concrete request path + method to its key.
 *
 * Duplicate keys removed in this revision:
 *   - `users-plan` (shadowed by `users`; POST now uses `users-plan-grant`)
 *   - `legal-versions` (shadowed by `legal-id-versions`)
 *   - `auth` and `gate` (pages, not API routes)
 */

import {
  ROUTE_DEFINITIONS as SHARED_ROUTE_DEFINITIONS,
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

/**
 * Paths that must never be blocked by the route-level rate-limit guard: they
 * either run before auth exists (login, callback, MFA) or are the bootstrap
 * unlock. Login already enforces its own stricter limits via
 * adminLoginRateLimit.
 */
export const AUTH_BOOTSTRAP_PREFIXES = [
  "/api/auth",
  "/api/mfa",
  "/api/gate",
  "/api/login",
  "/api/security-events",
] as const;

const ADMIN_DEFINITIONS: SharedRouteDefinition[] = SHARED_ROUTE_DEFINITIONS.filter(
  (d) => d.app === "admin"
);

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
