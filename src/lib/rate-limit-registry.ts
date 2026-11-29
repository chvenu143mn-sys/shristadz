/**
 * Shared rate-limit route registry (main app + admin app).
 *
 * This module is the single source of truth for WHICH routes are rate limited,
 * which HTTP methods each route exposes, and what the hardcoded default policy
 * is. Runtime overrides live in the database (`main_rate_limit_policies` and
 * `admin_rate_limit_policies`) and are resolved by each app's policy loader.
 *
 * DEBT-003: this file is byte-identical in `src/lib/` and
 * `apps/admin/src/lib/` (enforced by `npm run verify:lib-fork`). It must stay
 * dependency-free: no `server-only`, no Next.js imports, no sibling modules.
 *
 * Route keys are derived deterministically from the normalized route pattern
 * (`routeKeyFromPattern`). Admin routes that predate this registry keep their
 * legacy keys through an explicit `key` override, because those keys are
 * already stored in `admin_rate_limit_policies`. New routes must not add an
 * override: the derived key is the only key.
 */

export const RATE_LIMIT_APPS = ["main", "admin"] as const;
export type RateLimitApp = (typeof RATE_LIMIT_APPS)[number];

export const RATE_LIMIT_SCOPES = ["ip", "user", "admin", "global"] as const;
export type RateLimitScope = (typeof RATE_LIMIT_SCOPES)[number];

/**
 * Categories are documentation, not enforcement: they explain WHY a limit was
 * chosen. The admin table still stores its original 7-value enum; the main
 * table stores text so new categories do not require a migration.
 */
export const RATE_LIMIT_CATEGORIES = [
  "read",
  "write",
  "search",
  "analytics",
  "auth",
  "upload",
  "comment",
  "bulk",
  "purge",
  "health",
  "webhook",
  "expensive",
  "sensitive",
  "destructive",
] as const;
export type RouteCategory = (typeof RATE_LIMIT_CATEGORIES)[number];

/** Values accepted by the pre-existing `admin_rate_limit_category` enum. */
export const ADMIN_POLICY_CATEGORIES = [
  "read",
  "write",
  "expensive",
  "auth",
  "sensitive",
  "destructive",
  "webhook",
] as const;
export type AdminPolicyCategory = (typeof ADMIN_POLICY_CATEGORIES)[number];

export function isAdminPolicyCategory(value: string): value is AdminPolicyCategory {
  return (ADMIN_POLICY_CATEGORIES as readonly string[]).includes(value);
}

export type RouteAuth = "public" | "authenticated" | "admin";
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";
export type RegistryMethod = HttpMethod | "*";

export type RateLimitDefault = {
  limit: number;
  windowMs: number;
  scope: RateLimitScope;
};

export type RouteSpec = {
  /** Explicit key override. Omit to derive from `pattern`. */
  key?: string;
  pattern: string;
  category: RouteCategory;
  auth: RouteAuth;
  notes: string;
  /** Method → default policy. A `*` entry applies to methods without one. */
  defaults: Partial<Record<RegistryMethod, RateLimitDefault>>;
};

export type RouteDefinition = {
  app: RateLimitApp;
  key: string;
  pattern: string;
  method: RegistryMethod;
  category: RouteCategory;
  auth: RouteAuth;
  default: RateLimitDefault;
  notes: string;
};

export type RouteMatch = {
  definition: RouteDefinition;
  spec: RouteSpec;
  /** The concrete method that matched (HEAD falls back to GET). */
  method: HttpMethod;
};

/**
 * `/api/users/[id]` → `users-id`
 * `/api/legal/versions/[id]` → `legal-versions-id`
 * `/api/` → `root`
 */
export function routeKeyFromPattern(pattern: string): string {
  const slug = pattern
    .replace(/\?.*$/, "")
    .replace(/^\/api\/?/, "")
    .replace(/\[([^\]]+)\]/g, "$1")
    .replace(/\/+/g, "-")
    .replace(/[^a-zA-Z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return slug || "root";
}

const MINUTE = 60_000;
const HOUR = 3_600_000;

/** Read default: generous enough for a browse page firing several GETs. */
const read = (limit = 120, scope: RateLimitScope = "ip"): RateLimitDefault => ({
  limit,
  windowMs: MINUTE,
  scope,
});
/** Authenticated read: one counter per account, not per network. */
const userRead = (limit = 60): RateLimitDefault => read(limit, "user");
/** Interactive write (comment, like, save, follow). */
const userWrite = (limit = 30): RateLimitDefault => ({
  limit,
  windowMs: MINUTE,
  scope: "user",
});
/** Unauthenticated write / public endpoint with a body. */
const ipWrite = (limit = 30): RateLimitDefault => ({
  limit,
  windowMs: MINUTE,
  scope: "ip",
});
/** Expensive or abuse-prone write measured per hour. */
const userHour = (limit: number): RateLimitDefault => ({
  limit,
  windowMs: HOUR,
  scope: "user",
});
const ipHour = (limit: number): RateLimitDefault => ({
  limit,
  windowMs: HOUR,
  scope: "ip",
});
const globalMinute = (limit: number): RateLimitDefault => ({
  limit,
  windowMs: MINUTE,
  scope: "global",
});
const adminRead = (limit = 60): RateLimitDefault => read(limit, "admin");
const adminWrite = (limit = 20): RateLimitDefault => ({
  limit,
  windowMs: MINUTE,
  scope: "admin",
});

/* -------------------------------------------------------------------------- */
/* Main app — 98 route files                                                  */
/* -------------------------------------------------------------------------- */

export const MAIN_ROUTE_SPECS: readonly RouteSpec[] = [
  /* metrics (token-gated, fail-closed) */
  {
    pattern: "/api/metrics",
    category: "sensitive",
    auth: "public",
    notes: "In-process runtime metrics; the route requires OBSERVABILITY_ENABLED and a bearer token.",
    defaults: { GET: read(30), DELETE: ipWrite(5) },
  },

  /* tracked outbound redirects */
  {
    pattern: "/api/r/v/[id]",
    category: "analytics",
    auth: "public",
    notes: "Server-resolved product link with HTTPS + marketplace allowlist and session-attributed click.",
    defaults: { GET: read(60) },
  },
  {
    pattern: "/api/r/d/[id]",
    category: "analytics",
    auth: "public",
    notes: "Server-resolved active deal URL with allowlist and session-attributed click.",
    defaults: { GET: read(60) },
  },  /* auth */
  {
    pattern: "/api/auth/change-email",
    category: "sensitive",
    auth: "authenticated",
    notes: "Email-change preflight (GET) and request (POST).",
    defaults: { GET: userRead(10), POST: userHour(5) },
  },
  {
    pattern: "/api/auth/change-password",
    category: "auth",
    auth: "authenticated",
    notes: "Password change. Inline route also enforces 5/min IP + 20/h IP.",
    defaults: { POST: userRead(5) },
  },
  {
    pattern: "/api/auth/linked-accounts",
    category: "auth",
    auth: "authenticated",
    notes: "List, link and unlink OAuth identities.",
    defaults: { GET: userRead(60), POST: userHour(10), DELETE: userHour(10) },
  },
  {
    pattern: "/api/auth/mfa",
    category: "auth",
    auth: "authenticated",
    notes: "MFA state, setup, verification and recovery.",
    defaults: { GET: userRead(30), POST: userRead(10), PATCH: userRead(10) },
  },

  /* billing */
  {
    pattern: "/api/billing/cancel",
    category: "sensitive",
    auth: "authenticated",
    notes: "Subscription cancellation.",
    defaults: { POST: userHour(5) },
  },
  {
    pattern: "/api/billing/checkout",
    category: "sensitive",
    auth: "authenticated",
    notes: "Checkout session creation.",
    defaults: { POST: userRead(3) },
  },
  {
    pattern: "/api/billing/requirements",
    category: "read",
    auth: "authenticated",
    notes: "Pending subscription legal requirements (commercial-terms gate).",
    defaults: { GET: userRead(30) },
  },
  {
    pattern: "/api/billing/plan-change",
    category: "sensitive",
    auth: "authenticated",
    notes: "Plan change.",
    defaults: { POST: userHour(3) },
  },
  {
    pattern: "/api/billing/status",
    category: "read",
    auth: "authenticated",
    notes: "Billing status poll.",
    defaults: { GET: userRead(30) },
  },
  {
    pattern: "/api/billing/verify",
    category: "sensitive",
    auth: "authenticated",
    notes: "Payment verification.",
    defaults: { POST: userRead(5) },
  },

  /* blocks */
  {
    pattern: "/api/blocks",
    category: "read",
    auth: "authenticated",
    notes: "Block list (GET) and block (POST).",
    defaults: { GET: userRead(60), POST: userWrite(20) },
  },
  {
    pattern: "/api/blocks/[id]",
    category: "write",
    auth: "authenticated",
    notes: "Unblock.",
    defaults: { DELETE: userWrite(20) },
  },

  /* brand */
  {
    pattern: "/api/brand/application",
    category: "write",
    auth: "authenticated",
    notes: "Brand application status and submission.",
    defaults: { GET: userRead(60), POST: userHour(5) },
  },
  {
    pattern: "/api/brand/profile",
    category: "write",
    auth: "authenticated",
    notes: "Brand profile update.",
    defaults: { POST: userHour(10) },
  },
  {
    pattern: "/api/brands",
    category: "read",
    auth: "public",
    notes: "Brand directory.",
    defaults: { GET: read(120) },
  },
  {
    pattern: "/api/brands/[id]",
    category: "read",
    auth: "public",
    notes: "Brand detail.",
    defaults: { GET: read(120) },
  },

  /* categories */
  {
    pattern: "/api/categories",
    category: "read",
    auth: "public",
    notes: "Category list.",
    defaults: { GET: read(120) },
  },

  /* brand */
  {
    pattern: "/api/brand/dashboard",
    category: "analytics",
    auth: "authenticated",
    notes: "Brand dashboard analytics (ownership-guarded RPC).",
    defaults: { GET: userRead(60) },
  },
  {
    pattern: "/api/brand/deals-analytics",
    category: "analytics",
    auth: "authenticated",
    notes: "Brand all-deals analytics.",
    defaults: { GET: userRead(60) },
  },
  {
    pattern: "/api/brand/deals/[id]/analytics",
    category: "analytics",
    auth: "authenticated",
    notes: "Brand per-deal analytics.",
    defaults: { GET: userRead(60) },
  },

  /* creator */
  {
    pattern: "/api/creator/analytics/insights",
    category: "analytics",
    auth: "authenticated",
    notes: "Creator insight cards (pulse, follower growth, best time).",
    defaults: { GET: userRead(60) },
  },
  {
    pattern: "/api/creator/analytics",
    category: "analytics",
    auth: "authenticated",
    notes: "Creator workspace analytics.",
    defaults: { GET: userRead(60) },
  },
  {
    pattern: "/api/creator/analytics/export",
    category: "analytics",
    auth: "authenticated",
    notes: "Analytics CSV export — expensive.",
    defaults: { GET: userRead(10) },
  },
  {
    pattern: "/api/creator/application",
    category: "write",
    auth: "authenticated",
    notes: "Creator application status and submission.",
    defaults: { GET: userRead(60), POST: userHour(5) },
  },
  {
    pattern: "/api/creator/elite",
    category: "sensitive",
    auth: "authenticated",
    notes: "Elite request/accept/reject.",
    defaults: { GET: userRead(60), POST: userHour(5) },
  },
  {
    pattern: "/api/creator/videos/[id]/analytics",
    category: "analytics",
    auth: "authenticated",
    notes: "Per-video creator analytics.",
    defaults: { GET: userRead(60) },
  },
  {
    pattern: "/api/creators",
    category: "read",
    auth: "public",
    notes: "Creator directory.",
    defaults: { GET: read(120) },
  },
  {
    pattern: "/api/creators/[id]",
    category: "read",
    auth: "public",
    notes: "Creator detail.",
    defaults: { GET: read(120) },
  },

  /* cron — global counter so a runaway scheduler cannot multiply across regions */
  {
    pattern: "/api/cron/account-cleanup",
    category: "sensitive",
    auth: "admin",
    notes: "Vercel cron. Requires CRON_SECRET; global counter.",
    defaults: { GET: globalMinute(2) },
  },
  {
    pattern: "/api/cron/subscription-reconcile",
    category: "sensitive",
    auth: "admin",
    notes: "Vercel cron. Requires CRON_SECRET; global counter.",
    defaults: { GET: globalMinute(2) },
  },
  {
    pattern: "/api/cron/subscription-reminders",
    category: "sensitive",
    auth: "admin",
    notes: "Vercel cron. Requires CRON_SECRET; global counter.",
    defaults: { GET: globalMinute(2) },
  },

  /* diagnostics */
  {
    pattern: "/api/csp-report",
    category: "write",
    auth: "public",
    notes: "CSP violation collector. Inline route also enforces 30/min per token/IP.",
    defaults: { POST: ipWrite(30) },
  },
  {
    pattern: "/api/events/batch",
    category: "analytics",
    auth: "public",
    notes: "Client interaction event batch.",
    defaults: { POST: ipWrite(60) },
  },
  {
    pattern: "/api/vitals",
    category: "analytics",
    auth: "public",
    notes: "Core Web Vitals beacon.",
    defaults: { POST: ipWrite(10) },
  },

  /* deals */
  {
    pattern: "/api/deal-categories",
    category: "read",
    auth: "public",
    notes: "Deal category list.",
    defaults: { GET: read(60) },
  },
  {
    pattern: "/api/deals",
    category: "read",
    auth: "public",
    notes: "Deal listing.",
    defaults: { GET: read(30) },
  },
  {
    pattern: "/api/deals/[id]",
    category: "read",
    auth: "public",
    notes: "Deal detail.",
    defaults: { GET: read(30) },
  },
  {
    pattern: "/api/deals/[id]/tap",
    category: "write",
    auth: "authenticated",
    notes: "Deal tap / outbound click.",
    defaults: { POST: userWrite(20) },
  },
  {
    pattern: "/api/deals/new",
    category: "write",
    auth: "authenticated",
    notes: "Brand deal creation — tight hourly ceiling.",
    defaults: { POST: userHour(10) },
  },

  /* feed */
  {
    pattern: "/api/feed",
    category: "read",
    auth: "authenticated",
    notes: "Feed pages. One counter per account; guests fall back to IP.",
    defaults: { GET: userRead(60) },
  },

  /* feedback */
  {
    pattern: "/api/feedback",
    category: "write",
    auth: "authenticated",
    notes: "Settings feedback form — 3 per 10 minutes.",
    defaults: { POST: { limit: 3, windowMs: 600_000, scope: "user" } },
  },

  /* flow */
  {
    pattern: "/api/flow/state",
    category: "read",
    auth: "authenticated",
    notes: "Flow/nav state poll.",
    defaults: { GET: userRead(120) },
  },

  /* hashtags */
  {
    pattern: "/api/hashtags/[tag]/detail",
    category: "search",
    auth: "public",
    notes: "Hashtag detail. Inline route also enforces 300/h IP.",
    defaults: { GET: read(30) },
  },
  {
    pattern: "/api/hashtags/trending",
    category: "search",
    auth: "public",
    notes: "Trending hashtags. Inline route also enforces 300/h IP.",
    defaults: { GET: read(30) },
  },
  {
    pattern: "/api/hashtags/videos",
    category: "search",
    auth: "public",
    notes: "Videos for a hashtag.",
    defaults: { GET: read(30) },
  },

  /* health / version */
  {
    pattern: "/api/health",
    category: "health",
    auth: "public",
    notes: "Legacy liveness probe (public boolean; per-integration detail needs CRON_SECRET).",
    defaults: { GET: read(60) },
  },
  {
    pattern: "/api/health/live",
    category: "health",
    auth: "public",
    notes: "Public liveness for external uptime monitors. No dependencies touched.",
    defaults: { GET: read(120) },
  },
  {
    pattern: "/api/health/ready",
    category: "health",
    auth: "public",
    notes: "Public readiness: pings Postgres. 503 when the DB is unreachable.",
    defaults: { GET: read(60) },
  },
  {
    pattern: "/api/status",
    category: "health",
    auth: "public",
    notes: "Public status document for the external status page (operational/degraded).",
    defaults: { GET: read(60) },
  },
  {
    pattern: "/api/errors",
    category: "sensitive",
    auth: "public",
    notes: "Client error bridge. Unauthenticated by design; per-IP capped, vendor-forwarded only when enabled.",
    defaults: { POST: ipWrite(30) },
  },
  {
    pattern: "/api/version",
    category: "health",
    auth: "public",
    notes: "Client version check.",
    defaults: { GET: read(60) },
  },

  /* legal */
  {
    pattern: "/api/legal/[slug]",
    category: "read",
    auth: "public",
    notes: "Public legal document.",
    defaults: { GET: read(120) },
  },
  {
    pattern: "/api/legal/accept",
    category: "sensitive",
    auth: "authenticated",
    notes: "Record policy acceptance.",
    defaults: { POST: userWrite(20) },
  },
  {
    pattern: "/api/legal/acknowledge",
    category: "sensitive",
    auth: "authenticated",
    notes: "Record policy acknowledgement.",
    defaults: { POST: userWrite(20) },
  },
  {
    pattern: "/api/legal/consent",
    category: "sensitive",
    auth: "authenticated",
    notes: "Read and change analytics consent.",
    defaults: { GET: userRead(60), POST: userWrite(20) },
  },
  {
    pattern: "/api/legal/reject",
    category: "sensitive",
    auth: "authenticated",
    notes: "Record policy rejection.",
    defaults: { POST: userWrite(20) },
  },
  {
    pattern: "/api/legal/notice",
    category: "sensitive",
    auth: "authenticated",
    notes: "Acknowledge a privacy notice.",
    defaults: { POST: userWrite(20) },
  },
  {
    pattern: "/api/legal/history",
    category: "read",
    auth: "authenticated",
    notes: "User-facing legal/consent decision history.",
    defaults: { GET: userRead(30) },
  },
  {
    pattern: "/api/legal/status",
    category: "read",
    auth: "authenticated",
    notes: "Policy acceptance status.",
    defaults: { GET: userRead(30) },
  },
  {
    pattern: "/api/content",
    category: "read",
    auth: "public",
    notes: "Published CMS content (batch read).",
    defaults: { GET: read(120) },
  },

  /* markdown (agent rewrite target) */
  {
    pattern: "/api/markdown",
    category: "read",
    auth: "public",
    notes: "Agent markdown renderer. Rewritten from page routes by middleware.",
    defaults: { GET: read(120) },
  },

  /* me */
  {
    pattern: "/api/me",
    category: "read",
    auth: "authenticated",
    notes: "Current profile read (GET) and update (PATCH).",
    defaults: { GET: userRead(60), PATCH: userRead(10) },
  },
  {
    pattern: "/api/me/account-paths",
    category: "read",
    auth: "authenticated",
    notes: "SP1 account-path contract.",
    defaults: { GET: userRead(60) },
  },
  {
    pattern: "/api/onboarding/hashtags",
    category: "write",
    auth: "authenticated",
    notes: "Onboarding interest picker. Route also caps at 10/min per IP.",
    defaults: { POST: userWrite(10) },
  },
  {
    pattern: "/api/me/creator-status",
    category: "read",
    auth: "authenticated",
    notes: "Creator trust and upload allowance (uncached).",
    defaults: { GET: userRead(60) },
  },
  {
    pattern: "/api/me/avatar",
    category: "upload",
    auth: "authenticated",
    notes: "Avatar upload.",
    defaults: { POST: userRead(5) },
  },
  {
    pattern: "/api/me/delete",
    category: "purge",
    auth: "authenticated",
    notes: "Account deletion status check (GET) and request (DELETE).",
    defaults: { GET: userHour(20), DELETE: userHour(20) },
  },
  {
    pattern: "/api/me/export",
    category: "sensitive",
    auth: "authenticated",
    notes: "Data export — expensive, 3/hour.",
    defaults: { GET: userHour(3) },
  },
  {
    pattern: "/api/me/privacy",
    category: "sensitive",
    auth: "authenticated",
    notes: "Privacy settings read/write.",
    defaults: { GET: userRead(60), PATCH: userRead(60) },
  },
  {
    pattern: "/api/me/clear-watch-history",
    category: "sensitive",
    auth: "authenticated",
    notes: "Delete the user's watch history (right to erasure).",
    defaults: { POST: userHour(5) },
  },
  {
    pattern: "/api/me/verify-password",
    category: "auth",
    auth: "authenticated",
    notes: "Re-authentication before sensitive actions.",
    defaults: { POST: { limit: 5, windowMs: 300_000, scope: "user" } },
  },
  {
    pattern: "/api/me/videos",
    category: "read",
    auth: "authenticated",
    notes: "Media library listing.",
    defaults: { GET: userRead(60) },
  },

  /* notifications */
  {
    pattern: "/api/notifications",
    category: "read",
    auth: "authenticated",
    notes: "Notification list (GET) and mark-read (PATCH).",
    defaults: { GET: userRead(30), PATCH: userWrite(20) },
  },
  {
    pattern: "/api/notifications/track",
    category: "write",
    auth: "authenticated",
    notes: "Notification delivery tracking.",
    defaults: { POST: userRead(120) },
  },
  {
    pattern: "/api/notifications/unread",
    category: "read",
    auth: "authenticated",
    notes: "Unread count poll.",
    defaults: { GET: userRead(30) },
  },

  /* products */
  {
    pattern: "/api/products",
    category: "read",
    auth: "public",
    notes: "Product listing.",
    defaults: { GET: read(120) },
  },
  {
    pattern: "/api/products/[id]",
    category: "read",
    auth: "public",
    notes: "Product detail.",
    defaults: { GET: read(120) },
  },
  {
    pattern: "/api/products/[id]/clicks",
    category: "analytics",
    auth: "public",
    notes: "Product click analytics.",
    defaults: { GET: read(120) },
  },
  {
    pattern: "/api/products/[id]/dupes",
    category: "read",
    auth: "authenticated",
    notes: "Duplicate-product check.",
    defaults: { GET: read(60) },
  },
  {
    pattern: "/api/products/[id]/questions",
    category: "comment",
    auth: "public",
    notes: "Product Q&A read (GET) and ask (POST).",
    defaults: { GET: read(120), POST: userWrite(10) },
  },
  {
    pattern: "/api/products/check-url",
    category: "read",
    auth: "authenticated",
    notes: "Product URL validation.",
    defaults: { GET: userRead(30) },
  },
  {
    pattern: "/api/products/upload-image",
    category: "upload",
    auth: "authenticated",
    notes: "Product image upload.",
    defaults: { POST: userRead(10) },
  },

  /* push */
  {
    pattern: "/api/push/preferences",
    category: "read",
    auth: "authenticated",
    notes: "Push preference read/write.",
    defaults: { GET: userRead(30), POST: userRead(30) },
  },
  {
    pattern: "/api/push/quiet-hours",
    category: "read",
    auth: "authenticated",
    notes: "Quiet hours read/write.",
    defaults: { GET: userRead(30), PUT: userWrite(20) },
  },
  {
    pattern: "/api/push/subscribe",
    category: "write",
    auth: "authenticated",
    notes: "Register a push subscription.",
    defaults: { POST: userWrite(20) },
  },
  {
    pattern: "/api/push/unsubscribe",
    category: "write",
    auth: "authenticated",
    notes: "Remove a push subscription.",
    defaults: { POST: userWrite(20) },
  },
  {
    pattern: "/api/push/vapid-public-key",
    category: "read",
    auth: "public",
    notes: "VAPID public key.",
    defaults: { GET: read(120) },
  },

  /* referral */
  {
    pattern: "/api/referral/visit",
    category: "write",
    auth: "public",
    notes: "Referral landing visit.",
    defaults: { POST: ipWrite(10) },
  },

  /* reports */
  {
    pattern: "/api/reports",
    category: "write",
    auth: "authenticated",
    notes: "Report list (GET) and submit (POST).",
    defaults: { GET: userRead(60), POST: userHour(10) },
  },

  /* saved */
  {
    pattern: "/api/saved",
    category: "read",
    auth: "authenticated",
    notes: "Saved videos.",
    defaults: { GET: userRead(30) },
  },

  /* discovery */
  {
    pattern: "/api/search",
    category: "search",
    auth: "public",
    notes: "Search. Inline route also enforces 300/h IP.",
    defaults: { GET: read(30) },
  },
  {
    pattern: "/api/suggestions",
    category: "search",
    auth: "public",
    notes: "Search suggestions.",
    defaults: { GET: read(120) },
  },
  {
    pattern: "/api/trending",
    category: "read",
    auth: "public",
    notes: "Trending videos.",
    defaults: { GET: read(120) },
  },
  {
    pattern: "/api/username/availability",
    category: "search",
    auth: "public",
    notes: "Username availability check.",
    defaults: { GET: read(30) },
  },

  /* users */
  {
    pattern: "/api/users/[id]",
    category: "read",
    auth: "public",
    notes: "Public profile.",
    defaults: { GET: read(120) },
  },
  {
    pattern: "/api/users/[id]/follow",
    category: "write",
    auth: "authenticated",
    notes: "Follow/unfollow.",
    defaults: { POST: userWrite(30) },
  },
  {
    pattern: "/api/users/[id]/followers",
    category: "read",
    auth: "public",
    notes: "Follower list.",
    defaults: { GET: read(120) },
  },
  {
    pattern: "/api/users/[id]/following",
    category: "read",
    auth: "public",
    notes: "Following list.",
    defaults: { GET: read(120) },
  },
  {
    pattern: "/api/users/[id]/liked",
    category: "read",
    auth: "public",
    notes: "Liked videos.",
    defaults: { GET: read(120) },
  },
  {
    pattern: "/api/users/by-username/[username]",
    category: "read",
    auth: "public",
    notes: "Public profile by username.",
    defaults: { GET: read(120) },
  },

  /* videos */
  {
    pattern: "/api/videos",
    category: "upload",
    auth: "authenticated",
    notes: "Publish a video.",
    defaults: { POST: userRead(10) },
  },
  {
    pattern: "/api/videos/[id]",
    category: "read",
    auth: "public",
    notes: "Video detail (GET) and delete (DELETE).",
    defaults: { GET: read(120), DELETE: userRead(10) },
  },
  {
    pattern: "/api/videos/[id]/comments",
    category: "comment",
    auth: "public",
    notes: "Comment list (GET) and create (POST).",
    defaults: { GET: read(120), POST: userWrite(20) },
  },
  {
    pattern: "/api/videos/[id]/comments/[commentId]",
    category: "comment",
    auth: "authenticated",
    notes: "Delete a comment.",
    defaults: { DELETE: userWrite(30) },
  },
  {
    pattern: "/api/videos/[id]/like",
    category: "write",
    auth: "authenticated",
    notes: "Like/unlike.",
    defaults: { POST: userWrite(60) },
  },
  {
    pattern: "/api/videos/[id]/save",
    category: "write",
    auth: "authenticated",
    notes: "Save/unsave.",
    defaults: { POST: userWrite(60) },
  },
  {
    pattern: "/api/videos/[id]/share",
    category: "write",
    auth: "authenticated",
    notes: "Share event.",
    defaults: { POST: userWrite(30) },
  },
  {
    pattern: "/api/videos/[id]/watermark",
    category: "upload",
    auth: "authenticated",
    notes: "Watermark status/render.",
    defaults: { GET: userRead(30) },
  },
  {
    pattern: "/api/videos/create-upload",
    category: "upload",
    auth: "authenticated",
    notes: "Bunny TUS upload ticket — 5/hour.",
    defaults: { POST: userHour(5) },
  },

  /* waitlist / weekly (data-only endpoints, still rate limited) */
  {
    pattern: "/api/waitlist",
    category: "write",
    auth: "public",
    notes: "Waitlist signup — 5/hour per IP.",
    defaults: { POST: ipHour(5) },
  },
  {
    pattern: "/api/weekly",
    category: "read",
    auth: "public",
    notes: "Weekly strip data (no in-app caller).",
    defaults: { GET: read(60) },
  },

  {
    pattern: "/api/warm-status",
    category: "read",
    auth: "public",
    notes: "Warmer status read (GET) + warmer self-announce (POST).",
    defaults: { GET: read(120), POST: ipWrite(30) },
  },

  /* webhooks — provider retries need headroom; signatures are the auth */
  {
    pattern: "/api/webhooks/bunny",
    category: "webhook",
    auth: "public",
    notes: "Bunny Stream webhook. Signature/IP allowlist is the auth.",
    defaults: { POST: ipWrite(120) },
  },  {
    pattern: "/api/webhooks/razorpay",
    category: "webhook",
    auth: "public",
    notes: "Razorpay webhook. Signature is the auth; 300/min matches the global proxy ceiling.",
    defaults: { POST: ipWrite(300) },
  },
];

/**
 * Main-app keys are derived at runtime from the pattern. The registry test
 * asserts every key equals `routeKeyFromPattern(pattern)`.
 */
export type MainRateLimitKey = string;

/* -------------------------------------------------------------------------- */
/* Admin app — 62 route files                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Admin keys that predate this registry and are already stored in
 * `admin_rate_limit_policies`. Every other admin key is derived from its
 * pattern. Do not add entries here for new routes.
 */
const ADMIN_LEGACY_KEYS: Record<string, string> = {
  "/api/users/[id]/purge": "users-purge",
  "/api/categories/[id]/image": "categories-image",
  "/api/categories/[id]/transfer": "categories-transfer",
  "/api/applications/[kind]/[id]": "applications-id",
};

export const ADMIN_ROUTE_SPECS: readonly RouteSpec[] = [
  /* self-management */
  {
    pattern: "/api/admin-rate-limits",
    category: "sensitive",
    auth: "admin",
    notes: "Rate-limit policy management API (this console).",
    defaults: { GET: adminRead(60), POST: adminWrite(20), DELETE: adminRead(10) },
  },

  /* cms */
  {
    pattern: "/api/content",
    category: "write",
    auth: "admin",
    notes: "CMS content list + upsert drafts.",
    defaults: { GET: adminRead(60), PUT: adminWrite(20) },
  },
  {
    pattern: "/api/content/[id]",
    category: "write",
    auth: "admin",
    notes: "CMS content delete + publish.",
    defaults: { DELETE: adminWrite(20), POST: adminWrite(20) },
  },
  {
    pattern: "/api/content/[id]/versions",
    category: "write",
    auth: "admin",
    notes: "CMS version history + rollback.",
    defaults: { GET: adminRead(60), POST: adminWrite(20) },
  },
  {
    pattern: "/api/cms/media",
    category: "write",
    auth: "admin",
    notes: "CMS media library read/add.",
    defaults: { GET: adminRead(60), POST: adminWrite(20) },
  },
  {
    pattern: "/api/cms/media/[id]",
    category: "write",
    auth: "admin",
    notes: "CMS media delete.",
    defaults: { DELETE: adminRead(10) },
  },
  {
    pattern: "/api/cms/pages",
    category: "read",
    auth: "admin",
    notes: "CMS SEO pages list (GET) and create (POST).",
    defaults: { GET: adminRead(60), POST: adminWrite(20) },
  },
  {
    pattern: "/api/cms/pages/[id]",
    category: "write",
    auth: "admin",
    notes: "CMS SEO page update (PATCH) and delete (DELETE).",
    defaults: { PATCH: adminWrite(20), DELETE: adminRead(10) },
  },

  /* deal-categories release (slot-level admin action) */
  {
    key: "deal-categories-release",
    pattern: "/api/deal-categories/[id]/slots/[slotId]/release",
    category: "write",
    auth: "admin",
    notes: "Release a RESERVED deal slot (release_deal_post).",
    defaults: { POST: adminWrite(20) },
  },

  /* users */
  {
    pattern: "/api/users",
    category: "read",
    auth: "admin",
    notes: "User list (GET), profile update (PATCH), plan grant (POST → users-plan-grant).",
    defaults: { GET: adminRead(60), PATCH: adminWrite(20) },
  },
  {
    key: "users-plan-grant",
    pattern: "/api/users",
    category: "sensitive",
    auth: "admin",
    notes: "Plan grant/downgrade via POST /api/users. Separate key from read/update.",
    defaults: { POST: adminRead(10) },
  },
  {
    key: "users-purge",
    pattern: "/api/users/[id]/purge",
    category: "destructive",
    auth: "admin",
    notes: "Permanent account purge — 30-day grace window already expired.",
    defaults: { POST: adminRead(3) },
  },
  {
    pattern: "/api/users/[id]/moderation",
    category: "write",
    auth: "admin",
    notes: "Creator trust read (GET) and grant/revoke/hold actions (PATCH).",
    defaults: { GET: adminRead(60), PATCH: adminWrite(20) },
  },

  /* videos */
  {
    pattern: "/api/videos",
    category: "read",
    auth: "admin",
    notes: "Video listing (GET) and metadata update (PATCH).",
    defaults: { GET: adminRead(60), PATCH: adminWrite(20) },
  },
  {
    pattern: "/api/videos/bulk",
    category: "write",
    auth: "admin",
    notes: "Bulk video metadata updates.",
    defaults: { PATCH: adminRead(10) },
  },
  {
    pattern: "/api/videos/[id]",
    category: "read",
    auth: "admin",
    notes: "Video review detail: signed playback, risk signals, reports, audit trail.",
    defaults: { GET: adminRead(60) },
  },

  /* deals */
  {
    pattern: "/api/deals",
    category: "read",
    auth: "admin",
    notes: "Deal listing (GET) and creation (POST).",
    defaults: { GET: adminRead(60), POST: adminWrite(20) },
  },
  {
    pattern: "/api/deals/[id]",
    category: "read",
    auth: "admin",
    notes: "Deal detail (GET), update (PATCH), delete (DELETE).",
    defaults: { GET: adminRead(60), PATCH: adminWrite(20), DELETE: adminRead(10) },
  },
  {
    pattern: "/api/deals/bulk",
    category: "write",
    auth: "admin",
    notes: "Bulk deal operations.",
    defaults: { PATCH: adminRead(10) },
  },
  {
    pattern: "/api/deal-categories",
    category: "read",
    auth: "admin",
    notes: "Deal category listing (GET) and creation (POST).",
    defaults: { GET: adminRead(60), POST: adminWrite(20) },
  },
  {
    pattern: "/api/deal-categories/[id]",
    category: "read",
    auth: "admin",
    notes: "Deal category detail (GET), update (PATCH), delete (DELETE).",
    defaults: { GET: adminRead(60), PATCH: adminWrite(20), DELETE: adminRead(10) },
  },

  /* moderation / comments */
  {
    pattern: "/api/moderation",
    category: "write",
    auth: "admin",
    notes: "Content moderation actions.",
    defaults: { GET: adminRead(60), PATCH: adminWrite(20) },
  },
  {
    pattern: "/api/moderation/rescore",
    category: "write",
    auth: "admin",
    notes: "Re-run the deterministic risk scorer for one video (no status change).",
    defaults: { POST: adminWrite(20) },
  },
  {
    pattern: "/api/comments",
    category: "write",
    auth: "admin",
    notes: "Comment moderation.",
    defaults: { GET: adminRead(60), PATCH: adminWrite(20), DELETE: adminRead(20) },
  },
  {
    pattern: "/api/comments/bulk",
    category: "write",
    auth: "admin",
    notes: "Bulk comment moderation.",
    defaults: { PATCH: adminRead(10) },
  },

  /* categories */
  {
    pattern: "/api/categories",
    category: "read",
    auth: "admin",
    notes: "Category listing (GET) and creation (POST).",
    defaults: { GET: adminRead(60), POST: adminWrite(20) },
  },
  {
    pattern: "/api/categories/[id]",
    category: "read",
    auth: "admin",
    notes: "Category update (PATCH) and delete (DELETE).",
    defaults: { PATCH: adminWrite(20), DELETE: adminRead(10) },
  },
  {
    key: "categories-image",
    pattern: "/api/categories/[id]/image",
    category: "write",
    auth: "admin",
    notes: "Category image upload.",
    defaults: { POST: adminRead(10) },
  },
  {
    key: "categories-transfer",
    pattern: "/api/categories/[id]/transfer",
    category: "sensitive",
    auth: "admin",
    notes: "Category ownership transfer.",
    defaults: { POST: adminRead(10) },
  },

  /* brands / creators / dashboard */
  {
    pattern: "/api/brands",
    category: "read",
    auth: "admin",
    notes: "Brand listing (GET) and update (PATCH).",
    defaults: { GET: adminRead(60), PATCH: adminWrite(20) },
  },
  {
    pattern: "/api/creators",
    category: "read",
    auth: "admin",
    notes: "Creator listing (GET) and update (PATCH).",
    defaults: { GET: adminRead(60), PATCH: adminWrite(20) },
  },
  {
    pattern: "/api/brand-dashboard",
    category: "read",
    auth: "admin",
    notes: "Brand dashboard data.",
    defaults: { GET: adminRead(60) },
  },

  /* analytics */
  {
    pattern: "/api/analytics",
    category: "expensive",
    auth: "admin",
    notes: "Analytics aggregation — expensive.",
    defaults: { GET: adminRead(30) },
  },
  {
    pattern: "/api/cohorts/d7",
    category: "expensive",
    auth: "admin",
    notes: "D7 cohort data.",
    defaults: { GET: adminRead(20) },
  },
  {
    pattern: "/api/counts",
    category: "read",
    auth: "admin",
    notes: "Aggregate counts.",
    defaults: { GET: adminRead(60) },
  },
  {
    pattern: "/api/push-health",
    category: "read",
    auth: "admin",
    notes: "Push notification health.",
    defaults: { GET: adminRead(30) },
  },
  {
    pattern: "/api/notifications/overview",
    category: "read",
    auth: "admin",
    notes: "Notification ops overview dashboard.",
    defaults: { GET: adminRead(30) },
  },
  {
    pattern: "/api/notifications/audience",
    category: "read",
    auth: "admin",
    notes: "Recipient count preview for the broadcast composer.",
    defaults: { GET: adminRead(30) },
  },
  {
    pattern: "/api/notifications/devices",
    category: "read",
    auth: "admin",
    notes: "Native FCM device registry.",
    defaults: { GET: adminRead(60) },
  },
  {
    pattern: "/api/notifications/queue",
    category: "read",
    auth: "admin",
    notes: "Delivery queue / per-device ledger monitor.",
    defaults: { GET: adminRead(60) },
  },
  {
    pattern: "/api/campaigns",
    category: "write",
    auth: "admin",
    notes: "Notification campaigns (create/list + actions).",
    defaults: { GET: adminRead(60), POST: adminWrite(20) },
  },
  {
    pattern: "/api/campaigns/[id]",
    category: "write",
    auth: "admin",
    notes: "Campaign actions (submit/approve/schedule/cancel).",
    defaults: { POST: adminWrite(20) },
  },
  {
    pattern: "/api/campaigns/stats",
    category: "read",
    auth: "admin",
    notes: "Campaign outcome analytics.",
    defaults: { GET: adminRead(30) },
  },
  {
    pattern: "/api/health/detailed",
    category: "read",
    auth: "admin",
    notes: "Detailed health check.",
    defaults: { GET: adminRead(30) },
  },
  {
    pattern: "/api/scaling",
    category: "read",
    auth: "admin",
    notes: "Scaling alerts.",
    defaults: { GET: adminRead(30) },
  },

  /* audit / security / logs */
  {
    pattern: "/api/audit-logs",
    category: "read",
    auth: "admin",
    notes: "Audit log reads.",
    defaults: { GET: adminRead(30) },
  },
  {
    pattern: "/api/security-events",
    category: "read",
    auth: "admin",
    notes:
      "Security event reads, plus the client failure beacons the panel posts " +
      "(L-1). The route is an auth-bootstrap prefix, so the guard skips it; the " +
      "POST default only keeps the method inventory complete.",
    defaults: { GET: adminRead(30), POST: adminWrite(60) },
  },
  {
    pattern: "/api/search-misses",
    category: "read",
    auth: "admin",
    notes: "Search miss logs.",
    defaults: { GET: adminRead(30), PATCH: adminWrite(20) },
  },

  /* reports */
  {
    pattern: "/api/reports",
    category: "read",
    auth: "admin",
    notes: "Report listing (GET) and triage (PATCH).",
    defaults: { GET: adminRead(60), PATCH: adminWrite(20) },
  },
  {
    pattern: "/api/reports/[id]",
    category: "read",
    auth: "admin",
    notes: "Report detail.",
    defaults: { GET: adminRead(60) },
  },
  {
    pattern: "/api/reports/[id]/audit",
    category: "read",
    auth: "admin",
    notes: "Report audit trail.",
    defaults: { GET: adminRead(60) },
  },

  /* inbox / intent / waitlist */
  {
    pattern: "/api/inbox",
    category: "read",
    auth: "admin",
    notes: "Admin inbox.",
    defaults: { GET: adminRead(30) },
  },
  {
    pattern: "/api/intent",
    category: "read",
    auth: "admin",
    notes: "Intent graph data.",
    defaults: { GET: adminRead(30) },
  },
  {
    pattern: "/api/waitlist",
    category: "read",
    auth: "admin",
    notes: "Waitlist reads (historical).",
    defaults: { GET: adminRead(30) },
  },

  /* settings / operations */
  {
    pattern: "/api/maintenance",
    category: "sensitive",
    auth: "admin",
    notes: "Maintenance mode toggle.",
    defaults: { GET: adminRead(60), POST: adminRead(10) },
  },
  {
    pattern: "/api/settings/brand-features",
    category: "sensitive",
    auth: "admin",
    notes: "Brand features master switch.",
    defaults: { GET: adminRead(60), POST: adminRead(10) },
  },
  {
    pattern: "/api/storage",
    category: "read",
    auth: "admin",
    notes: "Storage management.",
    defaults: { GET: adminRead(30) },
  },
  {
    pattern: "/api/ops/admins",
    category: "sensitive",
    auth: "admin",
    notes: "Admin roster and MFA status reads.",
    defaults: { GET: adminRead(30) },
  },
  {
    pattern: "/api/ops/feed",
    category: "read",
    auth: "admin",
    notes: "Feed distribution status reads.",
    defaults: { GET: adminRead(60) },
  },
  {
    pattern: "/api/ops/monitor",
    category: "read",
    auth: "admin",
    notes: "Integration monitoring aggregate.",
    defaults: { GET: adminRead(60) },
  },
  {
    pattern: "/api/ops/privacy",
    category: "sensitive",
    auth: "admin",
    notes: "Privacy/deletion request reads.",
    defaults: { GET: adminRead(30) },
  },
  {
    pattern: "/api/ops/subscriptions",
    category: "read",
    auth: "admin",
    notes: "Read-only plan distribution.",
    defaults: { GET: adminRead(30) },
  },
  {
    pattern: "/api/ops/incidents",
    category: "write",
    auth: "admin",
    notes: "Incident management CRUD.",
    defaults: { GET: adminRead(60), POST: adminWrite(20), PATCH: adminWrite(20) },
  },
  {
    pattern: "/api/ops/payments",
    category: "sensitive",
    auth: "admin",
    notes: "Read-only payment webhook events.",
    defaults: { GET: adminRead(30) },
  },
  {
    pattern: "/api/uploads",
    category: "read",
    auth: "admin",
    notes: "Upload management.",
    defaults: { GET: adminRead(60), PATCH: adminWrite(20) },
  },
  {
    pattern: "/api/referrals",
    category: "read",
    auth: "admin",
    notes: "Referral reads.",
    defaults: { GET: adminRead(30) },
  },

  /* legal */
  {
    pattern: "/api/legal",
    category: "read",
    auth: "admin",
    notes: "Legal document listing (GET) and creation (POST).",
    defaults: { GET: adminRead(60), POST: adminWrite(20) },
  },
  {
    pattern: "/api/legal/enforcement",
    category: "sensitive",
    auth: "admin",
    notes: "Service legal enforcement config (GET list, PUT upsert).",
    defaults: { GET: adminRead(30), PUT: adminWrite(20) },
  },
  {
    pattern: "/api/legal/pending",
    category: "read",
    auth: "admin",
    notes: "Legal documents pending review.",
    defaults: { GET: adminRead(60) },
  },
  {
    pattern: "/api/legal/[id]",
    category: "read",
    auth: "admin",
    notes: "Legal document detail (GET) and update (PATCH).",
    defaults: { GET: adminRead(60), PATCH: adminWrite(20) },
  },
  {
    pattern: "/api/legal/[id]/versions",
    category: "read",
    auth: "admin",
    notes: "Legal document version list. The former `legal-versions` duplicate is gone.",
    defaults: { GET: adminRead(60) },
  },
  {
    pattern: "/api/legal/versions/[id]",
    category: "sensitive",
    auth: "admin",
    notes: "Legal version workflow (submit/approve/reject/publish/archive).",
    defaults: { POST: adminRead(10), PATCH: adminWrite(20) },
  },

  /* notifications */
  {
    pattern: "/api/notifications",
    category: "read",
    auth: "admin",
    notes: "Notification list (GET) and send (POST).",
    defaults: { GET: adminRead(60), POST: adminWrite(20) },
  },

  /* pricing / promotions */
  {
    pattern: "/api/pricing",
    category: "sensitive",
    auth: "admin",
    notes: "Pricing management.",
    defaults: { GET: adminRead(60), POST: adminWrite(20) },
  },
  {
    pattern: "/api/promotions",
    category: "read",
    auth: "admin",
    notes: "Promotion listing (GET) and creation (POST).",
    defaults: { GET: adminRead(60), POST: adminWrite(20) },
  },
  {
    pattern: "/api/promotions/[id]/decide",
    category: "destructive",
    auth: "admin",
    notes: "Promotion approve/reject.",
    defaults: { POST: adminRead(5) },
  },

  /* applications */
  {
    pattern: "/api/applications",
    category: "read",
    auth: "admin",
    notes: "Creator/brand application listing.",
    defaults: { GET: adminRead(60) },
  },
  {
    key: "applications-id",
    pattern: "/api/applications/[kind]/[id]",
    category: "sensitive",
    auth: "admin",
    notes: "Application approve/reject.",
    defaults: { POST: adminRead(10) },
  },

  /* catalog / pilots */
  {
    pattern: "/api/catalog",
    category: "read",
    auth: "admin",
    notes: "Catalog reads.",
    defaults: { GET: adminRead(60) },
  },
  {
    pattern: "/api/pilots",
    category: "read",
    auth: "admin",
    notes: "Pilot listing (GET) and creation (POST).",
    defaults: { GET: adminRead(60), POST: adminWrite(20) },
  },
  {
    pattern: "/api/pilots/[id]",
    category: "read",
    auth: "admin",
    notes: "Pilot detail (GET) and update (PATCH).",
    defaults: { GET: adminRead(60), PATCH: adminWrite(20) },
  },
  {
    pattern: "/api/pilots/[id]/products",
    category: "write",
    auth: "admin",
    notes: "Pilot product add/remove.",
    defaults: { POST: adminWrite(20), DELETE: adminRead(10) },
  },

  /* me / account */
  {
    pattern: "/api/me",
    category: "read",
    auth: "admin",
    notes: "Admin profile read (GET) and update (PATCH).",
    defaults: { GET: adminRead(60), PATCH: adminWrite(20) },
  },
  {
    pattern: "/api/me/change-password",
    category: "sensitive",
    auth: "admin",
    notes: "Admin password change.",
    defaults: { POST: adminRead(5) },
  },

  /* webhooks */
  {
    pattern: "/api/webhooks",
    category: "read",
    auth: "admin",
    notes: "Webhook event listing (GET) and replay/update (PATCH).",
    defaults: { GET: adminRead(60), PATCH: adminWrite(20) },
  },
];

/**
 * Explicit union so `ADMIN_RATE_LIMITS` can stay a total `Record` and a new
 * admin route cannot be added without a default policy.
 */
export type AdminRateLimitKey =
  | "admin-rate-limits"
  | "users"
  | "users-plan-grant"
  | "users-purge"
  | "videos"
  | "videos-bulk"
  | "videos-id"
  | "deals"
  | "deals-id"
  | "deals-bulk"
  | "deal-categories"
  | "deal-categories-id"
  | "deal-categories-release"
  | "moderation"
  | "comments"
  | "comments-bulk"
  | "categories"
  | "categories-id"
  | "categories-image"
  | "categories-transfer"
  | "brands"
  | "creators"
  | "brand-dashboard"
  | "analytics"
  | "cohorts-d7"
  | "counts"
  | "push-health"
  | "health-detailed"
  | "scaling"
  | "audit-logs"
  | "security-events"
  | "search-misses"
  | "reports"
  | "reports-id"
  | "reports-id-audit"
  | "inbox"
  | "intent"
  | "waitlist"
  | "maintenance"
  | "settings"
  | "storage"
  | "uploads"
  | "referrals"
  | "legal"
  | "legal-pending"
  | "legal-id"
  | "legal-id-versions"
  | "legal-versions-id"
  | "notifications"
  | "pricing"
  | "promotions"
  | "promotions-id-decide"
  | "applications"
  | "applications-id"
  | "catalog"
  | "pilots"
  | "pilots-id"
  | "pilots-id-products"
  | "me"
  | "me-change-password"
  | "cms-media-id"
  | "cms-pages"
  | "cms-pages-id"
  | "webhooks";

/* -------------------------------------------------------------------------- */
/* Expansion + matching                                                       */
/* -------------------------------------------------------------------------- */

function specKey(spec: RouteSpec, app: RateLimitApp): string {
  if (spec.key) return spec.key;
  if (app === "admin" && ADMIN_LEGACY_KEYS[spec.pattern]) {
    return ADMIN_LEGACY_KEYS[spec.pattern]!;
  }
  return routeKeyFromPattern(spec.pattern);
}

function expand(app: RateLimitApp, specs: readonly RouteSpec[]): RouteDefinition[] {
  const out: RouteDefinition[] = [];
  for (const spec of specs) {
    const key = specKey(spec, app);
    for (const [method, value] of Object.entries(spec.defaults)) {
      if (!value) continue;
      out.push({
        app,
        key,
        pattern: spec.pattern,
        method: method as RegistryMethod,
        category: spec.category,
        auth: spec.auth,
        default: value,
        notes: spec.notes,
      });
    }
  }
  return out;
}

export const ROUTE_SPECS: Record<RateLimitApp, readonly RouteSpec[]> = {
  main: MAIN_ROUTE_SPECS,
  admin: ADMIN_ROUTE_SPECS,
};

export const ROUTE_DEFINITIONS: RouteDefinition[] = [
  ...expand("main", MAIN_ROUTE_SPECS),
  ...expand("admin", ADMIN_ROUTE_SPECS),
];

const DEFINITIONS_BY_APP: Record<RateLimitApp, RouteDefinition[]> = {
  main: ROUTE_DEFINITIONS.filter((d) => d.app === "main"),
  admin: ROUTE_DEFINITIONS.filter((d) => d.app === "admin"),
};

const PATTERN_CACHE = new Map<string, RegExp>();

function patternToRegExp(pattern: string): RegExp {
  let re = PATTERN_CACHE.get(pattern);
  if (!re) {
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    re = new RegExp(`^${escaped.replace(/\\\[[^\]]+\\\]/g, "[^/]+")}/?$`);
    PATTERN_CACHE.set(pattern, re);
  }
  return re;
}

export function normalizePathname(pathname: string): string {
  const clean = pathname.replace(/\?.*$/, "").replace(/\/+$/, "");
  return clean || "/";
}

/**
 * HEAD is a metadata read of the same resource, so it uses the GET policy and
 * the GET counter. Without this a HEAD request could bypass a route's limit.
 */
export function effectiveMethod(method: string): string {
  const upper = method.toUpperCase();
  return upper === "HEAD" ? "GET" : upper;
}

/**
 * Match a concrete request path + method to a registry definition.
 *
 * Resolution order:
 *   1. Longest pattern wins (defence in depth if two patterns overlap).
 *   2. Exact method wins over a `*` entry.
 *   3. HEAD falls back to GET.
 *   4. OPTIONS is handled by middleware before this is called.
 */
export function matchRoute(
  app: RateLimitApp,
  pathname: string,
  method: string
): RouteMatch | null {
  const path = normalizePathname(pathname);
  const upper = effectiveMethod(method);
  const effective = upper;
  const candidates: Array<{ spec: RouteSpec; definition: RouteDefinition; specIndex: number }> = [];

  const specs = ROUTE_SPECS[app];
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i]!;
    if (!patternToRegExp(spec.pattern).test(path)) continue;
    const exact = spec.defaults[effective as RegistryMethod];
    const wildcard = spec.defaults["*"];
    const chosen = exact ?? wildcard;
    if (!chosen) continue;
    const definition = DEFINITIONS_BY_APP[app].find(
      (d) =>
        d.key === specKey(spec, app) &&
        d.pattern === spec.pattern &&
        d.method === (exact ? (effective as RegistryMethod) : "*")
    );
    if (!definition) continue;
    candidates.push({ spec, definition, specIndex: i });
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    if (b.spec.pattern.length !== a.spec.pattern.length) {
      return b.spec.pattern.length - a.spec.pattern.length;
    }
    return a.specIndex - b.specIndex;
  });

  const winner = candidates[0]!;
  return {
    definition: winner.definition,
    spec: winner.spec,
    method: effective as HttpMethod,
  };
}

/** Every method declared for a pattern (used by the admin editor). */
export function methodsForPattern(app: RateLimitApp, pattern: string): RegistryMethod[] {
  const methods = new Set<RegistryMethod>();
  for (const spec of ROUTE_SPECS[app]) {
    if (spec.pattern !== pattern) continue;
    for (const method of Object.keys(spec.defaults) as RegistryMethod[]) {
      methods.add(method);
    }
  }
  const order: RegistryMethod[] = ["GET", "POST", "PATCH", "DELETE", "PUT", "HEAD", "OPTIONS", "*"];
  return [...methods].sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

/** Find a definition by key + method, falling back to the key's `*` entry. */
export function findDefinition(
  app: RateLimitApp,
  key: string,
  method: string
): RouteDefinition | null {
  const upper = effectiveMethod(method);
  const defs = DEFINITIONS_BY_APP[app].filter((d) => d.key === key);
  if (defs.length === 0) return null;
  const exact = defs.find((d) => d.method === upper);
  if (exact) return exact;
  const wildcard = defs.find((d) => d.method === "*");
  if (wildcard) return wildcard;
  return null;
}

/** All definitions for one key, ordered method-first (GET, POST, ...). */
export function definitionsForKey(app: RateLimitApp, key: string): RouteDefinition[] {
  const order: RegistryMethod[] = ["GET", "POST", "PATCH", "DELETE", "PUT", "HEAD", "OPTIONS", "*"];
  return DEFINITIONS_BY_APP[app]
    .filter((d) => d.key === key)
    .sort((a, b) => order.indexOf(a.method) - order.indexOf(b.method));
}

/** Summary used by the admin console and coverage reports. */
export function registrySummary(): {
  main: { routes: number; methods: number; keys: number };
  admin: { routes: number; methods: number; keys: number };
} {
  const count = (app: RateLimitApp) => {
    const defs = DEFINITIONS_BY_APP[app];
    return {
      routes: new Set(defs.map((d) => d.pattern)).size,
      methods: defs.length,
      keys: new Set(defs.map((d) => d.key)).size,
    };
  };
  return { main: count("main"), admin: count("admin") };
}
