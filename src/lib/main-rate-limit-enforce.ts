import type { RateLimitEnforcement } from "./rate-limit";
import { effectiveMethod, type RateLimitScope } from "./rate-limit-registry";

export type RateLimitIdentity = {
  /** Trusted client address from `ipKey()` — never a raw header. */
  ip: string;
  /** Verified session subject, or null for a guest. */
  userId: string | null;
};

/**
 * Namespace every main-app counter under `rl:main:` so a route key can never
 * collide with the admin app's `rl:admin:` counters in the shared Upstash
 * database. The method is part of the key because GET and PATCH on the same
 * pattern are different operations with different policies.
 */
export function mainBucketKey(
  routeKey: string,
  method: string,
  scope: RateLimitScope,
  identity: RateLimitIdentity
): string {
  const base = `rl:main:${routeKey}:${effectiveMethod(method)}`;
  switch (scope) {
    case "global":
      return base;
    case "user":
      return `${base}:user:${identity.userId ?? `anon:${identity.ip}`}`;
    case "admin":
      return `${base}:admin:${identity.userId ?? `anon:${identity.ip}`}`;
    default:
      return `${base}:ip:${identity.ip}`;
  }
}

/** Headers that make a 429 self-describing and easy to verify in E2E tests. */
export function rateLimitPolicyHeaders(
  policy: RateLimitEnforcement,
  app: "main" | "admin",
  routeKey: string,
  method: string
): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(policy.limit),
    "X-RateLimit-Window": String(Math.ceil(policy.windowMs / 1000)),
    "X-RateLimit-Scope": policy.scope,
    "X-RateLimit-Policy": `${app}:${routeKey}:${method.toUpperCase()}`,
  };
}

export function applyRateLimitHeaders(
  response: { headers: Headers },
  policy: RateLimitEnforcement,
  app: "main" | "admin",
  routeKey: string,
  method: string
): Record<string, string> {
  const headers = rateLimitPolicyHeaders(policy, app, routeKey, method);
  for (const [name, value] of Object.entries(headers)) {
    response.headers.set(name, value);
  }
  return headers;
}
