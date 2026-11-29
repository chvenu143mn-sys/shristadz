/**
 * CANONICAL FLOW STATE + ROUTE RESOLUTION
 *
 * ONE decision process answers "where should this user go right now?".
 * Before this module the answer was computed independently in four places
 * (middleware `/` -> /feed, /auth/callback -> /feed, LoginForm -> /feed,
 * each page's own redirect), which is what produced the login duplication,
 * the onboarding bypass and the /creator <-> /billing style loops.
 *
 * This file is pure and import-safe for both server and client. The
 * authoritative inputs come from src/lib/flow/server.ts (server) or
 * /api/flow/state (client). Nothing here reads localStorage.
 */

import { isSafeRedirectPath } from "@/lib/redirect";

export type FlowStatus =
  | "AUTH_UNKNOWN"
  | "AUTH_LOADING"
  | "AUTH_ERROR"
  | "UNAUTHENTICATED"
  | "MFA_REQUIRED"
  | "ONBOARDING_COMPLETE"
  | "CREATOR_SUBSCRIPTION_REQUIRED"
  | "CREATOR_SETUP_REQUIRED"
  | "CREATOR_ACTIVE";

export type OnboardingStep = "welcome" | "interests" | "username" | "creator-intent";

export const ONBOARDING_STEPS: readonly OnboardingStep[] = ["welcome", "interests", "username", "creator-intent"];

export type FlowState = {
  status: FlowStatus;
  userId: string | null;
  role: string | null;
  username: string | null;
  name?: string | null;
  image?: string | null;
  onboardingStep: OnboardingStep | null;
  nextOnboardingStep: OnboardingStep | null;
  plan: string;
  planStatus: string;
  quota: { used: number; limit: number; remaining: number } | null;
  creatorSetupComplete: boolean;
  /**
   * Creator capability for THIS viewer  -  the exact predicate the /upload route
   * and the upload API enforce: role in {CREATOR, ADMIN}, or a BRAND with an
   * APPROVED CreatorApplication. Plan is deliberately absent: an approved
   * creator on FREE can upload, the plan only sets the quota.
   *
   * Resolved here because the flow gate already reads it (one query for a
   * non-BRAND, two for a BRAND); surfacing it lets every "show an upload button"
   * decision reuse that read instead of adding another. Guests and every status
   * short of a resolved capability are false, so the UI hides the action rather
   * than linking to a route that redirects.
   */
  canUpload: boolean;
  /**
   * Creator capability for THIS viewer, independent of the journey status.
   *
   * `canUpload` is the journey-gated affordance (an onboarding-incomplete
   * account has no upload button even if it holds capability). This field is
   * the raw capability predicate, so a route that only needs "may this person
   * reach the creator surface?" reads it instead of paying for a second
   * service-role capability query on top of the one the flow gate already made.
   */
  hasCreatorCapability: boolean;
  /** Human-readable reason, only set for AUTH_ERROR. */
  error?: string;
};

export const INITIAL_FLOW_STATE: FlowState = {
  status: "AUTH_UNKNOWN",
  userId: null,
  role: null,
  username: null,
  name: null,
  image: null,
  onboardingStep: null,
  nextOnboardingStep: null,
  plan: "FREE",
  planStatus: "NONE",
  quota: null,
  creatorSetupComplete: false,
  canUpload: false,
  hasCreatorCapability: false,
};

/**
 * Routes a guest may browse. Everything else requires a session.
 *
 * `/best/*` is here because those are the SEO landing pages: they are in the
 * sitemap at priority 0.7, they emit full title/description/OG metadata, and
 * every page they link to (`/video/*`, `/product/*`) is already public. Omitting
 * the prefix meant all 8 of them 307-redirected logged-out Googlebot to
 * `/login`, so 10 of the 25 sitemap URLs were redirects.
 *
 * `/security` is here because the page self-declares `canonical: "/security"`
 *  -  metadata that only makes sense for a page a crawler can actually reach.
 *
 * NOTE: `/h/[tag]` IS public: it emits canonical/OG metadata and its URLs are
 * in the sitemap, so gating it 307-redirected logged-out Googlebot to `/login`
 * for every tag page. The tag pages read only anonymous-visible data
 * (videos_by_hashtag / get_hashtag_detail), same as `/hashtags`, which was
 * already public. tests/e2e/onboarding-hashtags-oauth.spec.ts asserts this.
 * `/help`, `/categories` and `/hashtags` were originally left gated because
 * they were unlinked and absent from the sitemap, but they are static browse
 * content with no session-only data, so gating them only 307-redirected guests
 * for no benefit  -  they are public now (see
 * docs/seo/indexing-fix-2026-10-03.md).
 */
const PUBLIC_EXACT = new Set([
  "/",
  "/feed",
  "/search",
  "/search/results",
  "/trending",
  "/discover",
  "/deals",
  "/pricing",
  "/about",
  "/contact",
  "/privacy",
  "/security",
  "/help",
  "/categories",
  "/hashtags",
  "/legal",
  "/offline",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/waitlist",
  "/become-creator",
  "/login/mfa",
]);

const PUBLIC_PREFIXES = [
  "/video/",
  "/deals/",
  "/u/",
  "/category/",
  "/product/",
  "/brand/",
  "/best/",
  "/h/",
  "/legal/",
  "/auth/",
  "/api/",
  "/_next/",
  "/preview/",
];

/**
 * Routes still reachable while required onboarding is unfinished.
 * Account deletion and sign-out MUST stay reachable, otherwise the gate traps
 * the user in a flow they cannot leave.
 */
const ONBOARDING_ALLOWED_EXACT = new Set([
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/offline",
  "/privacy",
  "/about",
  "/contact",
  "/legal",
  "/logout",
  "/settings/delete",
  "/login/mfa",
]);

const ONBOARDING_ALLOWED_PREFIXES = ["/auth/", "/api/", "/legal/", "/_next/"];

export function normalizePath(pathname: string): string {
  if (!pathname) return "/";
  let p = pathname.split("?")[0].split("#")[0];
  if (!p.startsWith("/")) p = `/${p}`;
  if (p.length > 1 && p.endsWith("/")) p = p.replace(/\/+$/, "");
  return p || "/";
}

/**
 * Query keys allowed to survive a login hop. `?redirect=` is an open-redirect
 * boundary (src/lib/redirect.ts), so anything unrecognised is dropped rather
 * than passed through  -  `intent` only preselects a tab, it is never a
 * destination, and letting arbitrary keys ride along would re-open the hole
 * normalizePath deliberately closes.
 */
const LOGIN_QUERY_ALLOWLIST = new Set(["intent"]);

/** Rebuild `to` carrying only the allowlisted query keys copied from `from`. */
function carryQuery(to: string, from: string): string {
  const at = from.indexOf("?");
  if (at < 0) return to;
  const kept = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(from.slice(at + 1).split("#")[0])) {
    if (LOGIN_QUERY_ALLOWLIST.has(key) && value) kept.append(key, value);
  }
  const query = kept.toString();
  if (!query) return to;
  return `${to}${to.includes("?") ? "&" : "?"}${query}`;
}

function matches(pathname: string, exact: Set<string>, prefixes: readonly string[]): boolean {
  return exact.has(pathname) || prefixes.some((p) => pathname.startsWith(p));
}

export function isPublicPath(pathname: string): boolean {
  return matches(normalizePath(pathname), PUBLIC_EXACT, PUBLIC_PREFIXES);
}

export function isOnboardingAllowedPath(pathname: string): boolean {
  return matches(normalizePath(pathname), ONBOARDING_ALLOWED_EXACT, ONBOARDING_ALLOWED_PREFIXES);
}

export function loginPathFor(pathname: string): string {
  const p = normalizePath(pathname);
  if (p === "/" || isPublicPath(p)) return "/login";
  return `/login?redirect=${encodeURIComponent(carryQuery(p, pathname))}`;
}

/**
 * THE canonical resolver. Pure and idempotent: for a fixed state, applying it
 * twice yields the same destination, and every destination it returns is itself
 * allowed for that state (which is what makes redirect loops impossible).
 *
 * Returns null when the user should stay where they are.
 */
export function resolveDestination(state: FlowState, pathname: string): string | null {
  const path = normalizePath(pathname);

  // While auth is unresolved we must NOT redirect to /login. Treating "not
  // loaded yet" as "logged out" was a direct cause of the duplicate-login bug.
  if (state.status === "AUTH_UNKNOWN" || state.status === "AUTH_LOADING" || state.status === "AUTH_ERROR") {
    return null;
  }

  if (state.status === "UNAUTHENTICATED") {
    return isPublicPath(path) ? null : loginPathFor(pathname);
  }

  // ---- Second factor still outstanding -----------------------------------
  // A session exists (password verified) but the user has not passed the OTP
  // gate. Everything funnels to the challenge; no other authenticated route is
  // reachable until it clears. /login itself also routes to the challenge so a
  // back-navigation cannot reveal the credential form again.
  if (state.status === "MFA_REQUIRED") {
    if (path === "/login/mfa") return null;
    if (path === "/login" || path === "/signup") return "/login/mfa";
    // Escape hatches: a user whose PENDING ticket expired (or who reached this
    // state via OAuth) must still be able to sign out or delete their account.
    // Without these the funnel is a trap that no guard can release.
    if (path === "/logout" || path === "/settings/delete" || path === "/account/pending" || path === "/account/reactivate") {
      return null;
    }
    return "/login/mfa";
  }

  // ---- Authenticated from here on ----------------------------------------
  const home = authenticatedHome(state);

  // The auth forms are never re-shown to a user who has already moved past them.
  // This is what makes "open /login while signed in" land on the real destination
  // instead of asking for credentials twice.
  if (path === "/login" || path === "/signup") return home;

  // Onboarding has been removed entirely — username is collected at signup and
  // content preferences are optional. Redirect any legacy /onboarding access to /feed.
  if (path === "/onboarding") {
    return "/feed";
  }

  // A pending creator step is a nudge, never a cage. Only the creator-journey
  // surfaces are routed, so the journey keeps its order (plan -> setup ->
  // workspace) and login still lands there; every other route stays reachable.
  // Routing EVERY route here locked an un-subscribed creator to a single page
  // with no way to reach feed, search or settings.
  if (state.status === "CREATOR_SUBSCRIPTION_REQUIRED") {
    if (isOnboardingAllowedPath(path)) return null;
    if (path === "/settings/billing" || path === "/become-creator" || path === "/creator/setup") return null;
    if (path === "/creator/workspace" || path === "/") return CREATOR_BILLING_PATH;
    return null;
  }

  if (state.status === "CREATOR_SETUP_REQUIRED") {
    if (isOnboardingAllowedPath(path)) return null;
    if (path === "/creator/setup" || path === "/settings/billing" || path === "/become-creator") return null;
    if (path === "/creator/workspace" || path === "/") return "/creator/setup";
    return null;
  }

  if (state.status === "CREATOR_ACTIVE") {
    if (path === "/become-creator" || path === "/creator/setup") return "/creator/workspace";
    return null;
  }

  // ONBOARDING_COMPLETE  -  a normal, fully onboarded user with nothing pending.
  return null;
}

export const CREATOR_BILLING_PATH = "/settings/billing?intent=creator";

/**
 * The creator-journey status ladder, pure and unit-testable.
 *
 * This is the one place that decides whether an authenticated user with creator
 * capability is awaiting a subscription, awaiting setup, or active. Extracted
 * from getFlowState so every legal transition can be tested without mocking
 * RPCs. Admins skip the two creator gates (they are never made to subscribe or
 * finish setup) but an admin who IS an entitled, set-up creator still resolves
 * to CREATOR_ACTIVE.
 *
 * Transition rules (one status per user):
 *   - no capability            -> ONBOARDING_COMPLETE (consumer)
 *   - capability, not entitled -> CREATOR_SUBSCRIPTION_REQUIRED
 *   - capability, entitled, not set up -> CREATOR_SETUP_REQUIRED
 *   - capability, entitled, set up      -> CREATOR_ACTIVE
 * An approved application alone (capability) NEVER bypasses the subscription
 * requirement: the ladder is sequential and there is no direct path from
 * "approved" to "active" without a paid, ACTIVE subscription.
 */
export function resolveCreatorJourneyStatus(input: {
  hasCapability: boolean;
  subscriptionEntitled: boolean;
  creatorSetupComplete: boolean;
  isAdminAccount: boolean;
}): FlowStatus {
  if (!input.hasCapability) return "ONBOARDING_COMPLETE";
  if (!input.subscriptionEntitled) {
    return input.isAdminAccount ? "ONBOARDING_COMPLETE" : "CREATOR_SUBSCRIPTION_REQUIRED";
  }
  if (!input.creatorSetupComplete) {
    return input.isAdminAccount ? "ONBOARDING_COMPLETE" : "CREATOR_SETUP_REQUIRED";
  }
  return "CREATOR_ACTIVE";
}

/**
 * The one place that answers "where does this authenticated user belong?".
 * Every other redirect target in the app is derived from this, so the creator
 * journey (become creator -> plan & billing -> creator setup -> workspace) has
 * exactly one definition.
 */
export function authenticatedHome(state: FlowState): string {
  switch (state.status) {
    case "MFA_REQUIRED":
      return "/login/mfa";
    case "CREATOR_SUBSCRIPTION_REQUIRED":
      return CREATOR_BILLING_PATH;
    case "CREATOR_SETUP_REQUIRED":
      return "/creator/setup";
    case "CREATOR_ACTIVE":
      return "/creator/workspace";
    default:
      return "/feed";
  }
}

/** Landing destination after an explicit auth event (login, signup, callback). */
export function postAuthDestination(state: FlowState, requested?: string | null): string {
  const home = authenticatedHome(state);
  if (!requested) return home;
  const requestedPath = normalizePath(requested);
  // A requested path only wins when it is legal for this state  -  so an explicit
  // ?redirect= can never fight the resolver into a loop. Pending flow steps
  // (onboarding, billing, creator setup) always outrank it.
  if (home !== "/feed") return home;
  const resolved = resolveDestination(state, requestedPath);
  if (resolved !== null) return resolved;
  // The resolver kept the caller where they asked to go: the target must still
  // be same-origin, and only allowlisted query keys ride along with it.
  return isSafeRedirectPath(requested) ? carryQuery(requestedPath, requested) : home;
}

export function isCreatorRole(role: string | null): boolean {
  return role === "CREATOR" || role === "ADMIN";
}
