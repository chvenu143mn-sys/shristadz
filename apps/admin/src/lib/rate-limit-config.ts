/**
 * Centralized admin panel rate limit configuration (AGENTS.md §admin MFA / SP1).
 *
 * Every admin API route is keyed here so the rate-limit policy for the panel
 * has ONE source of truth instead of being scattered across N route files.
 * The key is the route path prefix (without leading `/api`), the value is the
 * named limit constant from `rate-limit.ts`.
 *
 * Reads are cheap (the proxy already applies API_PROXY = 120/min as the
 * edge backstop); the per-endpoint limits below are the tighter, action-aware
 * ceilings for the route's specific workload.
 */

import type { RateLimitSpec } from "./rate-limit";
import { ADMIN_READ, ADMIN_WRITE } from "./rate-limit";

export type AdminRateLimitKey =
  | "users"
  | "users-plan"
  | "users-purge"
  | "videos"
  | "videos-bulk"
  | "deals"
  | "deals-bulk"
  | "deal-categories"
  | "deal-categories-id"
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
  | "audit-logs"
  | "reports"
  | "reports-id"
  | "reports-id-audit"
  | "cohorts-d7"
  | "counts"
  | "inbox"
  | "intent"
  | "maintenance"
  | "feature-flags"
  | "landing-tests"
  | "waitlist"
  | "scaling"
  | "push-health"
  | "storage"
  | "uploads"
  | "settings"
  | "search-misses"
  | "referrals"
  | "security-events"
  | "legal"
  | "legal-pending"
  | "legal-id"
  | "legal-versions"
  | "legal-id-versions"
  | "legal-versions-id"
  | "notifications"
  | "pricing"
  | "promotions"
  | "promotions-id"
  | "promotions-id-decide"
  | "applications"
  | "applications-id"
  | "catalog"
  | "pilots"
  | "pilots-id"
  | "pilots-id-products"
  | "me"
  | "me-change-password"
  | "auth"
  | "gate"
  | "cms"
  | "cms-id"
  | "health-detailed"
  | "webhooks";

/**
 * Per-endpoint limit specs for the admin panel. Each entry maps a route key
 * to a { limit, windowMs } consumed by the shared rateLimitStore.
 *
 * Defaults: reads get ADMIN_READ (60/min), mutations get ADMIN_WRITE (20/min).
 * The edge proxy (proxy.ts) already caps at API_PROXY (120/min) for every
 * route, so these are the SECOND line of defense — action-specific ceilings.
 */
export const ADMIN_RATE_LIMITS: Record<AdminRateLimitKey, RateLimitSpec> = {
  // --- user management (mutations) ---
  "users": ADMIN_WRITE,
  "users-plan": ADMIN_WRITE,
  "users-purge": ADMIN_WRITE,

  // --- content (reads are cheap, mutations need a tighter ceiling) ---
  "videos": ADMIN_READ,
  "videos-bulk": ADMIN_WRITE,

  // --- deals ---
  "deals": ADMIN_READ,
  "deals-bulk": ADMIN_WRITE,
  "deal-categories": ADMIN_READ,
  "deal-categories-id": ADMIN_WRITE,

  // --- categories ---
  "categories": ADMIN_WRITE,
  "categories-id": ADMIN_WRITE,
  "categories-image": ADMIN_WRITE,
  "categories-transfer": ADMIN_WRITE,

  // --- moderation (writes to Video/Report) ---
  "moderation": ADMIN_WRITE,

  // --- comments ---
  "comments": ADMIN_WRITE,
  "comments-bulk": ADMIN_WRITE,

  // --- brands / creators / brand-dashboard (reads) ---
  "brands": ADMIN_READ,
  "creators": ADMIN_READ,
  "brand-dashboard": ADMIN_READ,

  // --- analytics / counts / push-health (reads) ---
  "analytics": ADMIN_READ,
  "cohorts-d7": ADMIN_READ,
  "counts": ADMIN_READ,
  "push-health": ADMIN_READ,

  // --- audit / logs (reads) ---
  "audit-logs": ADMIN_READ,
  "security-events": ADMIN_READ,
  "search-misses": ADMIN_READ,

  // --- reports (reads + bulk writes) ---
  "reports": ADMIN_READ,
  "reports-id": ADMIN_WRITE,
  "reports-id-audit": ADMIN_READ,

  // --- inbox / intent / waitlist / landing-tests (reads + writes) ---
  "inbox": ADMIN_READ,
  "intent": ADMIN_READ,
  "waitlist": ADMIN_READ,
  "landing-tests": ADMIN_WRITE,

  // --- settings / maintenance / feature flags / scaling / storage (writes) ---
  "maintenance": ADMIN_WRITE,
  "feature-flags": ADMIN_WRITE,
  "settings": ADMIN_WRITE,
  "scaling": ADMIN_READ,
  "storage": ADMIN_READ,
  "uploads": ADMIN_READ,
  "referrals": ADMIN_READ,

  // --- legal / documents ---
  "legal": ADMIN_WRITE,
  "legal-pending": ADMIN_WRITE,
  "legal-id": ADMIN_WRITE,
  "legal-versions": ADMIN_WRITE,
  "legal-id-versions": ADMIN_WRITE,

  // --- notifications ---
  "notifications": ADMIN_WRITE,

  // --- pricing / promotions ---
  "pricing": ADMIN_WRITE,
  "promotions": ADMIN_WRITE,
  "promotions-id": ADMIN_WRITE,

  // --- applications ---
  "applications": ADMIN_READ,
  "applications-id": ADMIN_WRITE,

  // --- catalog ---
  "catalog": ADMIN_READ,

  // --- cms ---
  "cms": ADMIN_WRITE,
  "cms-id": ADMIN_WRITE,

  // --- health ---
  "health-detailed": ADMIN_READ,

  // --- webhooks ---
  "webhooks": ADMIN_READ,

  // --- pilots ---
  "pilots": ADMIN_READ,
  "pilots-id": ADMIN_WRITE,
  "pilots-id-products": ADMIN_WRITE,

  // --- promotions (expanded) ---
  "promotions-id-decide": ADMIN_WRITE,

  // --- legal (expanded) ---
  "legal-versions-id": ADMIN_WRITE,

  // --- me / auth (account mutations) ---
  "me": ADMIN_WRITE,
  "me-change-password": ADMIN_WRITE,
  "auth": ADMIN_READ,

  // --- gate (already has its own tighter rate limit in /gate route) ---
  "gate": ADMIN_READ,
};

/**
 * Resolve a route path to its rate-limit key.
 *
 * Accepts both Next.js route patterns (`/api/users/[id]/purge`) and the
 * concrete request paths that `NextRequest` delivers (`/api/users/u1/purge`),
 * and always strips query strings before matching.
 *
 * e.g. "users/[id]/purge" -> "users-purge"
 *      "users/u1/purge"    -> "users-purge"
 *      "videos"            -> "videos"
 *      "deals/bulk"        -> "deals-bulk"
 */
export function routeKeyFromPath(pathname: string): AdminRateLimitKey | undefined {
  // Strip the query string first (concrete requests carry ?tab=... etc),
  // then the /api prefix, and any trailing slash.
  const cleanPath = pathname
    .replace(/\?.*$/, "")
    .replace(/^\/api\//, "")
    .replace(/\/$/, "");

  // Direct match — covers "analytics", "settings", "users", etc.
  if (cleanPath in ADMIN_RATE_LIMITS) return cleanPath as AdminRateLimitKey;

  // Nested routes need segment-level inspection.
  const parts = cleanPath.split("/");
  if (parts.length < 2) return undefined;

  const first = parts[0];
  const second = parts[1];

  // A segment counts as a dynamic param if it uses Next's [param] syntax
  // OR if it's a concrete runtime ID (e.g. "u1", "c1"). Concrete literal
  // suffixes like "purge", "transfer", "image", "bulk", "audit", "products",
  // "versions", "pending" and "change-password" are NOT params.
  const LITERAL_SUFFIXES = new Set([
    "purge", "transfer", "image", "bulk", "audit",
    "products", "versions", "pending", "change-password",
  ]);

  const isDynamic = (s: string | undefined): boolean =>
    !!s && !LITERAL_SUFFIXES.has(s);

  // users/[id] -> users
  // users/[id]/purge -> users-purge
  if (first === "users") {
    if (isDynamic(second) && parts[2] === "purge") return "users-purge";
    if (isDynamic(second)) return "users";
    return undefined;
  }

  // videos/bulk -> videos-bulk
  if (first === "videos") {
    if (second === "bulk") return "videos-bulk";
    if (isDynamic(second)) return "videos";
    return undefined;
  }

  // deals/bulk -> deals-bulk
  // deals/[id] -> deals
  if (first === "deals") {
    if (second === "bulk") return "deals-bulk";
    if (isDynamic(second)) return "deals";
    return "deals";
  }

  // deal-categories / deal-categories/[id]
  if (first === "deal-categories") {
    if (isDynamic(second)) return "deal-categories-id";
    return "deal-categories";
  }

  // categories / categories/[id] / categories/[id]/transfer|image
  if (first === "categories") {
    if (!second) return "categories";
    if (second === "transfer") return "categories-transfer";
    if (second === "image") return "categories-image";
    if (isDynamic(second) && parts[2] === "transfer") return "categories-transfer";
    if (isDynamic(second) && parts[2] === "image") return "categories-image";
    if (isDynamic(second)) return "categories-id";
    return undefined;
  }

  // moderation (single-segment write endpoint)
  if (first === "moderation") return "moderation";

  // comments / comments/bulk
  if (first === "comments") {
    if (second === "bulk") return "comments-bulk";
    return "comments";
  }

  // brands / creators / brand-dashboard
  if (first === "brands") return "brands";
  if (first === "creators") return "creators";
  if (first === "brand-dashboard") return "brand-dashboard";

  // analytics / counts / push-health / cohorts-d7
  if (first === "analytics") return "analytics";
  if (first === "counts") return "counts";
  if (first === "push-health") return "push-health";
  if (first === "cohorts" && second === "d7") return "cohorts-d7";

  // audit-logs / security-events / search-misses
  if (first === "audit-logs") return "audit-logs";
  if (first === "security-events") return "security-events";
  if (first === "search-misses") return "search-misses";

  // reports / reports/[id] / reports/[id]/audit
  if (first === "reports") {
    if (!second) return "reports";
    if (second === "audit" && isDynamic(parts[2])) return "reports-id-audit";
    if (isDynamic(second)) return "reports-id";
    return undefined;
  }

  // inbox / intent / waitlist / landing-tests
  if (first === "inbox") return "inbox";
  if (first === "intent") return "intent";
  if (first === "waitlist") return "waitlist";
  if (first === "landing-tests") return "landing-tests";

  // settings / maintenance / feature-flags
  if (first === "maintenance") return "maintenance";
  if (first === "feature-flags") return "feature-flags";
  if (first === "settings") return "settings";
  if (first === "scaling") return "scaling";
  if (first === "storage") return "storage";
  if (first === "uploads") return "uploads";
  if (first === "referrals") return "referrals";

  // legal / legal/[id] / legal/[id]/versions / legal/[id]/pending
  // legal/versions/[id]
  if (first === "legal") {
    if (!second) return "legal";
    // legal/versions (no further segments)
    if (second === "versions") {
      if (parts.length >= 3) return "legal-versions-id";
      return "legal-versions";
    }
    if (second === "pending") return "legal-pending";
    // legal/[id]/versions (concrete id then literal "versions")
    if (isDynamic(second) && parts.length >= 3 && parts[2] === "versions") return "legal-id-versions";
    if (isDynamic(second)) return "legal-id";
    return undefined;
  }

  // notifications
  if (first === "notifications") return "notifications";

  // cms / cms/[id]
  if (first === "cms") {
    if (isDynamic(second)) return "cms-id";
    return "cms";
  }

  // health/detailed (fixed path)
  if (cleanPath === "health/detailed") return "health-detailed";

  // webhooks
  if (first === "webhooks") return "webhooks";

  // pricing
  if (first === "pricing") return "pricing";

  // promotions / promotions/[id] / promotions/[id]/decide
  if (first === "promotions") {
    if (!second) return "promotions";
    if (second === "decide") return "promotions-id-decide";
    if (isDynamic(second) && parts[2] === "decide") return "promotions-id-decide";
    if (isDynamic(second)) return "promotions-id";
    return undefined;
  }

  // applications / applications/[id] / applications/[kind]/[id]
  if (first === "applications") {
    if (!second) return "applications";
    if (parts.length >= 3) return "applications-id";
    if (isDynamic(second)) return "applications";
    return undefined;
  }

  // catalog
  if (first === "catalog") return "catalog";

  // pilots / pilots/[id] / pilots/[id]/products
  if (first === "pilots") {
    if (!second) return "pilots";
    if (second === "products") return "pilots-id-products";
    if (isDynamic(second)) return "pilots-id";
    return undefined;
  }

  // me / me/change-password
  if (first === "me") {
    if (!second) return "me";
    if (second === "change-password") return "me-change-password";
    return undefined;
  }

  // auth
  if (first === "auth") return "auth";

  // gate
  if (first === "gate") return "gate";

  return undefined;
}

/**
 * Route definition metadata — used by the admin UI and coverage audit.
 * Each entry maps a route key to its human-readable pattern, HTTP method,
 * category, auth requirement, and the hardcoded default spec.
 *
 * This array is the single source of truth for the route inventory that the
 * policy loader and coverage audit scan.
 */
export type RouteCategory = "read" | "write" | "expensive" | "auth" | "sensitive" | "destructive" | "webhook";
export type RouteAuth = "admin" | "public" | "authenticated";

export type RouteDefinition = {
  key: AdminRateLimitKey;
  pattern: string;
  method: string;
  category: RouteCategory;
  auth: RouteAuth;
  notes: string | null;
};

export const ROUTE_DEFINITIONS: RouteDefinition[] = [
  { key: "users",            pattern: "/api/users",             method: "*",                    category: "write",     auth: "admin", notes: "User management endpoint" },
  { key: "users-plan",       pattern: "/api/users",             method: "*",                    category: "write",     auth: "admin", notes: "Plan change operations" },
  { key: "users-purge",      pattern: "/api/users/[id]/purge",  method: "POST",                 category: "destructive", auth: "admin", notes: "Permanent account purge — 30 day grace window already expired" },
  { key: "videos",           pattern: "/api/videos",            method: "*",                    category: "read",      auth: "admin", notes: "Video listing and bulk ops" },
  { key: "videos-bulk",      pattern: "/api/videos/bulk",       method: "PATCH",                category: "write",     auth: "admin", notes: "Bulk video metadata updates" },
  { key: "deals",            pattern: "/api/deals",             method: "*",                    category: "read",      auth: "admin", notes: "Deal listing" },
  { key: "deals-bulk",       pattern: "/api/deals/bulk",        method: "PATCH",                category: "write",     auth: "admin", notes: "Bulk deal operations" },
  { key: "deal-categories",   pattern: "/api/deal-categories",   method: "*",                    category: "read",      auth: "admin", notes: "Deal category listing" },
  { key: "deal-categories-id", pattern: "/api/deal-categories/[id]", method: "*",             category: "write",     auth: "admin", notes: "Deal category CRUD" },
  { key: "moderation",       pattern: "/api/moderation",        method: "*",                    category: "write",     auth: "admin", notes: "Content moderation actions" },
  { key: "comments",         pattern: "/api/comments",            method: "*",                    category: "write",     auth: "admin", notes: "Comment management" },
  { key: "comments-bulk",    pattern: "/api/comments/bulk",     method: "PATCH",                 category: "write",     auth: "admin", notes: "Bulk comment operations" },
  { key: "categories",       pattern: "/api/categories",        method: "*",                    category: "write",     auth: "admin", notes: "Category management" },
  { key: "categories-id",    pattern: "/api/categories/[id]",   method: "*",                    category: "write",     auth: "admin", notes: "Category CRUD" },
  { key: "categories-image", pattern: "/api/categories/[id]/image", method: "POST",           category: "write",     auth: "admin", notes: "Category image upload" },
  { key: "categories-transfer", pattern: "/api/categories/[id]/transfer", method: "POST",   category: "write",     auth: "admin", notes: "Category transfer" },
  { key: "brands",           pattern: "/api/brands",            method: "*",                    category: "read",      auth: "admin", notes: "Brand listing" },
  { key: "creators",         pattern: "/api/creators",           method: "*",                   category: "read",      auth: "admin", notes: "Creator listing" },
  { key: "brand-dashboard",  pattern: "/api/brand-dashboard",   method: "*",                    category: "read",      auth: "admin", notes: "Brand dashboard data" },
  { key: "analytics",        pattern: "/api/analytics",         method: "*",                    category: "expensive", auth: "admin", notes: "Analytics queries — expensive aggregation" },
  { key: "audit-logs",       pattern: "/api/audit-logs",        method: "*",                    category: "read",      auth: "admin", notes: "Audit log reads" },
  { key: "reports",            pattern: "/api/reports",           method: "*",                   category: "read",      auth: "admin", notes: "Reports listing" },
  { key: "reports-id",       pattern: "/api/reports/[id]",      method: "*",                    category: "write",     auth: "admin", notes: "Report mutations" },
  { key: "reports-id-audit", pattern: "/api/reports/[id]/audit", method: "*",                category: "read",      auth: "admin", notes: "Report audit reads" },
  { key: "cohorts-d7",       pattern: "/api/cohorts/d7",        method: "*",                    category: "read",      auth: "admin", notes: "D7 cohort data" },
  { key: "counts",           pattern: "/api/counts",            method: "*",                    category: "read",      auth: "admin", notes: "Aggregate counts" },
  { key: "inbox",            pattern: "/api/inbox",             method: "*",                    category: "read",      auth: "admin", notes: "Admin inbox" },
  { key: "intent",           pattern: "/api/intent",            method: "*",                    category: "read",      auth: "admin", notes: "Intent graph data" },
  { key: "maintenance",      pattern: "/api/maintenance",       method: "*",                    category: "write",     auth: "admin", notes: "Maintenance mode toggle" },
  { key: "feature-flags",    pattern: "/api/feature-flags",     method: "*",                    category: "write",     auth: "admin", notes: "Feature flag management" },
  { key: "landing-tests",    pattern: "/api/landing-tests",     method: "*",                    category: "write",     auth: "admin", notes: "Landing test management" },
  { key: "waitlist",         pattern: "/api/waitlist",          method: "*",                    category: "read",      auth: "admin", notes: "Waitlist reads" },
  { key: "scaling",          pattern: "/api/scaling",           method: "*",                    category: "read",      auth: "admin", notes: "Scaling alerts" },
  { key: "push-health",      pattern: "/api/push-health",       method: "*",                    category: "read",      auth: "admin", notes: "Push notification health" },
  { key: "storage",          pattern: "/api/storage",           method: "*",                    category: "read",      auth: "admin", notes: "Storage management reads" },
  { key: "uploads",          pattern: "/api/uploads",           method: "*",                    category: "read",      auth: "admin", notes: "Upload management reads" },
  { key: "settings",         pattern: "/api/settings",          method: "*",                    category: "write",     auth: "admin", notes: "Settings changes" },
  { key: "search-misses",    pattern: "/api/search-misses",     method: "*",                    category: "read",      auth: "admin", notes: "Search miss logs" },
  { key: "referrals",        pattern: "/api/referrals",         method: "*",                    category: "read",      auth: "admin", notes: "Referral reads" },
  { key: "security-events",  pattern: "/api/security-events",   method: "*",                    category: "read",      auth: "admin", notes: "Security event reads" },
  { key: "legal",            pattern: "/api/legal",             method: "*",                    category: "write",     auth: "admin", notes: "Legal document management" },
  { key: "legal-pending",    pattern: "/api/legal/pending",     method: "*",                    category: "write",     auth: "admin", notes: "Legal pending management" },
  { key: "legal-id",         pattern: "/api/legal/[id]",        method: "*",                    category: "write",     auth: "admin", notes: "Legal doc CRUD" },
  { key: "legal-versions",   pattern: "/api/legal/[id]/versions", method: "*",                category: "write",     auth: "admin", notes: "Legal document versions listing" },
  { key: "legal-id-versions", pattern: "/api/legal/[id]/versions", method: "*",              category: "write",     auth: "admin", notes: "Legal doc version management by id" },
  { key: "legal-versions-id", pattern: "/api/legal/versions/[id]", method: "*",               category: "write",     auth: "admin", notes: "Legal doc version (top-level dynamic route)" },
  { key: "notifications",    pattern: "/api/notifications",     method: "*",                    category: "write",     auth: "admin", notes: "Notification management" },
  { key: "pricing",          pattern: "/api/pricing",           method: "*",                    category: "write",     auth: "admin", notes: "Pricing management" },
  { key: "promotions",       pattern: "/api/promotions",        method: "*",                    category: "write",     auth: "admin", notes: "Promotion management" },
  { key: "promotions-id",    pattern: "/api/promotions/[id]",   method: "*",                    category: "write",     auth: "admin", notes: "Promotion CRUD" },
  { key: "promotions-id-decide", pattern: "/api/promotions/[id]/decide", method: "POST",   category: "destructive", auth: "admin", notes: "Promotion approve/reject" },
  { key: "applications",     pattern: "/api/applications",      method: "*",                    category: "read",      auth: "admin", notes: "Application listing" },
  { key: "applications-id",  pattern: "/api/applications/[kind]/[id]", method: "POST",       category: "write",     auth: "admin", notes: "Application approve/reject" },
  { key: "catalog",          pattern: "/api/catalog",           method: "*",                    category: "read",      auth: "admin", notes: "Catalog reads" },
  { key: "pilots",           pattern: "/api/pilots",            method: "*",                    category: "read",      auth: "admin", notes: "Pilot listing" },
  { key: "pilots-id",        pattern: "/api/pilots/[id]",       method: "*",                    category: "write",     auth: "admin", notes: "Pilot CRUD" },
  { key: "pilots-id-products", pattern: "/api/pilots/[id]/products", method: "*",          category: "write",     auth: "admin", notes: "Pilot product ops" },
  { key: "me",               pattern: "/api/me",                method: "*",                    category: "write",     auth: "admin", notes: "My admin profile" },
  { key: "me-change-password", pattern: "/api/me/change-password", method: "POST",           category: "sensitive", auth: "admin", notes: "Admin password change" },
  { key: "auth",             pattern: "/api/auth",              method: "*",                    category: "auth",      auth: "admin", notes: "Auth callbacks" },
  { key: "gate",             pattern: "/api/gate",              method: "*",                    category: "auth",      auth: "admin", notes: "Gate unlock" },
  { key: "cms",              pattern: "/api/cms",               method: "*",                    category: "write",     auth: "admin", notes: "CMS content management" },
  { key: "cms-id",           pattern: "/api/cms/[id]",          method: "*",                    category: "write",     auth: "admin", notes: "CMS content CRUD" },
  { key: "health-detailed",  pattern: "/api/health/detailed",   method: "GET",                  category: "read",      auth: "admin", notes: "Detailed health check" },
  { key: "webhooks",         pattern: "/api/webhooks",          method: "*",                    category: "read",      auth: "admin", notes: "Webhook event management" },
];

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
