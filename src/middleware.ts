import { NextResponse, type NextRequest } from "next/server";
import type { ResponseCookie } from "next/dist/compiled/@edge-runtime/cookies";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { matchRoute } from "@/lib/rate-limit-registry";
import { resolveMainPolicy } from "@/lib/main-rate-limit-policy";
import { applyRateLimitHeaders, mainBucketKey } from "@/lib/main-rate-limit-enforce";
import { verifyAccessTokenSubject } from "@/lib/jwt-verify";
import { logSecurityEvent } from "@/lib/security-log";
import { updateSession } from "@/lib/supabase/middleware";
import {
  MFA_COOKIE_BASE,
  MFA_NOT_REQUIRED_COOKIE,
  MFA_NOT_REQUIRED_TTL_SECONDS,
  MFA_PENDING_COOKIE,
  MFA_VERIFIED_COOKIE,
  mintNotRequiredTicket,
  verifyNotRequiredTicket,
  verifyTicket,
} from "@/lib/mfa-ticket";
import { SESSION_MARKER_COOKIE } from "@/lib/flow/client-role";
import { edgeTiming, sanitizeTimingHeaders } from "@/lib/server-timing";

// Security + routing chain for the main app.
// Next 15 resolves src/middleware.ts ONLY (src/proxy.ts is the Next 16
// convention and is dead code here). This file merges the former proxy.ts
// security chain (maintenance gate, CORS denial, rate limit, markdown
// rewrite) with the x-pathname stamp server components rely on.
//
// SESSION REFRESH (flow repair 2026-09-23): updateSession() existed in
// src/lib/supabase/middleware.ts but was NEVER called, so @supabase/ssr never
// rotated the access token. Once the ~1h token expired, server components saw
// no user and redirected to /login while the browser still held a valid
// refresh token  -  the duplicate-login / "returns to login" defect. It now runs
// here for every request that carries a session cookie.

const SESSION_COOKIE_RE = /^sb-.*-auth-token/;
const SESSION_REFRESH_TIMEOUT_MS = 4_000;
// updateSession()'s only effect is the cookie rotation it returns  -  its GoTrue
// answer is discarded (src/lib/supabase/middleware.ts awaits getUser() and uses
// nothing), so while the access token we already hold is well inside its
// lifetime there is nothing to rotate. Reading `exp` off that cookie removes one
// GoTrue round trip  -  DNS+TLS on a cold instance  -  from the critical path of
// most requests. An unreadable claim, a missing claim or an imminent expiry all
// fall through to the full check, so a malformed cookie can never pin a session.
const SESSION_REFRESH_SKIP_WHILE_FRESH_MS = 5 * 60_000;

const PROXY = { limit: 300, windowMs: 60_000 } as const;
const MAINTENANCE_CACHE_MS = 30_000;
const MAINTENANCE_FAIL_CACHE_MS = 300_000; // GF-20: circuit breaker  -  after 2 consecutive failures, stop taxing every request

let maintenanceCache: { enabled: boolean; at: number; failStreak: number } | null = null;

async function maintenanceEnabled(): Promise<boolean> {
  if (process.env.MAINTENANCE_MODE === "true") return true;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return false;

  // Circuit breaker: if Supabase is failing, cache "disabled" for 5 min
  // instead of 30s so a Supabase latency incident doesn't add 3s to
  // every cold maintenance check across all instances.
  if (maintenanceCache) {
    const failed = maintenanceCache.failStreak >= 2;
    const ttl = failed ? MAINTENANCE_FAIL_CACHE_MS : MAINTENANCE_CACHE_MS;
    if (Date.now() - maintenanceCache.at < ttl) {
      return maintenanceCache.enabled;
    }
  }
  try {
    const res = await fetch(`${url}/rest/v1/AppSetting?key=eq.maintenance_mode&select=value`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      const failStreak = (maintenanceCache?.failStreak ?? 0) + 1;
      maintenanceCache = { enabled: false, at: Date.now(), failStreak };
      return false;
    }
    const rows = (await res.json()) as Array<{ value?: unknown }>;
    const enabled = rows.some((r) => r.value === true || r.value === "true");
    maintenanceCache = { enabled, at: Date.now(), failStreak: 0 };
    return enabled;
  } catch {
    const failStreak = (maintenanceCache?.failStreak ?? 0) + 1;
    maintenanceCache = { enabled: false, at: Date.now(), failStreak };
    return false;
  }
}

// The API is same-origin. Explicitly deny cross-origin calls unless the origin
// is on the allowlist (CORS_ALLOWED_ORIGINS)  -  no default `*` is ever emitted.
//
// H8: the previous form allowed any request with NO Origin header, which is the
// documented CSRF bypass (non-browser clients and some legacy browsers omit it).
// `Sec-Fetch-Site` is sent by every modern browser, so it closes the cross-site
// case even when Origin is missing, without breaking server-to-server callers
// (Bunny/Razorpay webhooks, Vercel cron) which send neither header.
function allowedOrigin(request: NextRequest): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site === "cross-site") return false;

  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("host");
  if (host && (origin === `https://${host}` || origin === `http://${host}`)) return true;
  const allowlist = process.env.CORS_ALLOWED_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];
  return allowlist.some((o) => origin === o || origin === `${o}/`);
}

// Agentic crawlers get server-rendered markdown instead of the JS app shell,
// so video/profile/category pages are readable without executing JavaScript.
const AGENT_UA_RE =
  /(GPTBot|OAI-SearchBot|ChatGPT-User|PerplexityBot|Perplexity-User|ClaudeBot|Claude-Web|Claude-SearchBot|anthropic-ai|Google-Extended|Applebot-Extended|CCBot|Bytespider|omgili|meta-externalagent|Amazonbot)/i;

const MARKDOWN_PATHS = new Set(["/", "/about", "/contact", "/privacy", "/discover", "/trending"]);
const MARKDOWN_PREFIXES = ["/feed", "/search", "/video", "/u/", "/category"];
const NO_MARKDOWN_PREFIXES = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/onboarding",
  "/upload",
  "/profile",
  "/settings",
  "/saved",
  "/activity",
  "/product",
  "/brand",
  "/creator",
  "/become-creator",
  "/offline",
  "/legal",
  "/gate",
];

function isAgent(request: NextRequest): boolean {
  return AGENT_UA_RE.test(request.headers.get("user-agent") ?? "");
}

function acceptsMarkdown(request: NextRequest): boolean {
  return (request.headers.get("accept") ?? "").includes("text/markdown");
}

const ASSET_EXT_RE = /\.(?:png|jpe?g|gif|webp|avif|ico|svg|css|js|mjs|map|json|woff2?|ttf|otf|mp4|webm|mp3|pdf|txt|xml|webmanifest)$/i;

function wantsMarkdown(request: NextRequest, pathname: string): boolean {
  if (request.method !== "GET") return false;
  if (pathname.startsWith("/api/")) return false;
  if (ASSET_EXT_RE.test(pathname)) return false;
  if (NO_MARKDOWN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return false;
  return (
    (isAgent(request) || acceptsMarkdown(request)) &&
    (MARKDOWN_PATHS.has(pathname) || MARKDOWN_PREFIXES.some((p) => pathname.startsWith(p)))
  );
}

function wantsMarkdownFallback(request: NextRequest, pathname: string): boolean {
  if (request.method !== "GET") return false;
  if (wantsMarkdown(request, pathname)) return false;
  if (pathname.startsWith("/api/")) return false;
  if (ASSET_EXT_RE.test(pathname)) return false;
  if (NO_MARKDOWN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return false;
  return isAgent(request) || acceptsMarkdown(request);
}

// Legacy `/admin*` on the main domain → the standalone admin subdomain.
//
// Returns null (no redirect) unless the target is safe:
//  - NEXT_PUBLIC_ADMIN_URL set and parseable
//  - http(s) scheme only (blocks javascript:, data:, etc.)
//  - not the same host as this request (loop guard)
// The `/admin` prefix is stripped so `/admin/users` → `<admin>/users`, matching
// the admin app's route table (which has no `/admin` prefix). Path and query
// are preserved; the target origin is fixed by config, never by user input, so
// this cannot become an open redirect.
function adminRedirectTarget(request: NextRequest): URL | null {
  const configured = process.env.NEXT_PUBLIC_ADMIN_URL;
  if (!configured) return null;

  let base: URL;
  try {
    base = new URL(configured);
  } catch {
    return null;
  }
  if (base.protocol !== "https:" && base.protocol !== "http:") return null;

  const { pathname, search } = request.nextUrl;
  let rest = pathname.replace(/^\/admin(?=\/|$)/, "");
  if (!rest.startsWith("/")) rest = `/${rest}`;

  const target = new URL(`${rest}${search}`, base);

  // Defence in depth: `rest` could in principle be a network-path reference
  // (`//evil.com`) which would swap the origin. Next normalises `//` before this
  // runs, but the redirect must never depend on that.
  if (target.origin !== base.origin) return null;

  // Loop guard: never redirect onto the host we are already serving.
  const requestHost = request.headers.get("host");
  if (requestHost && target.host === requestHost) return null;

  return target;
}

// Per-request Content-Security-Policy with a nonce.
//
// script-src uses 'nonce-...' + 'strict-dynamic' so legitimate Next.js scripts
// (and scripts they inject) run while inline attacker scripts without the
// nonce are blocked. 'unsafe-inline' is NOT emitted; 'unsafe-eval' only in dev
// (React Fast Refresh). origins required by the app are allowlisted exactly:
// Vercel Analytics/Speed Insights, Cloudflare Turnstile, Bunny Stream embeds,
// Razorpay checkout (billing modal: script host + widget iframe),
// Microsoft Clarity (consent-gated  -  see src/services/analytics.ts).
//
// AUDIT LOW-4 (accepted risk, documented): style-src keeps 'unsafe-inline'  - 
// Tailwind v4 injects styles via <style> tags at runtime, so noncing styles
// breaks every page. Script execution remains nonce-gated, so inline styles
// cannot execute code; the residual risk is defacement-grade CSS injection,
// which requires an HTML-injection primitive that script-src already blocks.

// CSP-1 mitigation: a short-lived HMAC token embedded in the report-uri.
// The csp-report route verifies it and folds it into the rate-limit bucket
// key, so a client that can only forge request headers (e.g. XFF rightmost)
// cannot rotate its rate-limit bucket  -  minting a fresh token requires the
// server secret. Token is stateless (no shared KV needed in the Edge runtime).
//
// CSP_REPORT_HMAC_KEY is the ONLY key here (SEC-016): the SUPABASE_SERVICE_ROLE_KEY
// fallback that used to sit under it is what pulled a RLS-bypassing credential
// into the Edge bundle. Without the key the report-uri carries no token and the
// collector refuses to store the report  -  degraded telemetry, never a forged
// bucket.
function cspTokenKey(): string {
  return process.env.CSP_REPORT_HMAC_KEY ?? "";
}

// Edge-compatible HMAC (crypto.subtle)  -  works in the middleware Edge runtime.
// The key material is a constant env var, so the imported CryptoKey is cached
// per isolate and keyed on the key string: importKey is the expensive half and
// it used to run on every middleware invocation (documents, RSC navigations,
// prefetches and API fetches). The same key material yields the same key, so
// signatures are byte-identical to the per-request import.
let cspTokenKeyCache: { material: string; key: CryptoKey } | null = null;
async function cspTokenHmac(payload: string, key: string): Promise<string> {
  let ck: CryptoKey;
  if (cspTokenKeyCache && cspTokenKeyCache.material === key) {
    ck = cspTokenKeyCache.key;
  } else {
    ck = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    cspTokenKeyCache = { material: key, key: ck };
  }
  const sig = await crypto.subtle.sign("HMAC", ck, new TextEncoder().encode(payload));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Build the report-uri with a short-lived HMAC token (or bare URI when unkeyed). */
async function buildCspReportUri(origin: string): Promise<string> {
  const key = cspTokenKey();
  if (!key) return `${origin}/api/csp-report`;
  // 5-minute token: short enough to limit replay, long enough to ride a tab
  // across navigation without forcing a re-mint on every request.
  // Current 5-min bucket index. The route accepts exp ∈ {now, now-1}
  // (one bucket of clock/report skew), so a token minted in bucket N is
  // valid for reports arriving in bucket N or N+1  -  i.e. 5–10 min.
  // Minting now+1 (a future bucket) would reject every report made in the
  // same bucket as the page load  -  the primary case  -  silently disabling
  // the token-bound rate bucket.
  const exp = Math.floor(Date.now() / 300_000);
  const sig = await cspTokenHmac(`${exp}`, key);
  return `${origin}/api/csp-report?exp=${exp}&sig=${sig}`;
}

/**
 * Origins the browser is allowed to send data TO (SEC-017).
 *
 * The directive used to be `connect-src 'self' https: wss: …`, which makes the
 * allowlist universal  -  so any script that survived script-src (nonce +
 * strict-dynamic) could fetch or sendBeacon session-derived state to any host
 * on the internet, undoing the rest of the policy. Every host below is one the
 * app actually talks to from the browser:
 *
 *   Supabase   -  REST/Auth/Realtime (hls-free video playback is Bunny, not this)
 *   Bunny      -  Stream HLS manifests + segments, storage pull zones
 *   Clarity    -  consent-gated analytics + replay (src/services/analytics.ts)
 *   PostHog    -  consent-gated analytics, host is env-configurable
 *   Vercel     -  Analytics / Speed Insights beacons
 *   Turnstile  -  bot challenge (login/signup, src/components/ui/Turnstile.tsx)
 *   Razorpay   -  checkout modal script host and its API host
 *
 * If NEXT_PUBLIC_SUPABASE_URL is unset or unparseable the Supabase entries fall
 * back to the *.supabase.co suffix rather than being dropped: an unresolvable
 * origin must break the connection (fail closed), not silently open it up.
 */
function connectSrc(isDev: boolean): string {
  let supabaseOrigin = "";
  let supabaseWs = "";
  try {
    const u = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    if (u.protocol === "https:" || u.protocol === "http:") {
      supabaseOrigin = u.origin;
      supabaseWs = `${u.protocol === "http:" ? "ws:" : "wss:"}//${u.host}`;
    }
  } catch {
    /* fall through to the wildcard below */
  }
  if (!supabaseOrigin) {
    supabaseOrigin = "https://*.supabase.co";
    supabaseWs = "wss://*.supabase.co";
  }

  const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST;
  const posthogOrigin = posthogHost && /^https:\/\//.test(posthogHost) ? posthogHost : "";

  const hosts = [
    "'self'",
    supabaseOrigin,
    supabaseWs,
    "https://*.b-cdn.net",
    "https://*.bunnycdn.com",
    "https://iframe.mediadelivery.net",
    "https://*.clarity.ms",
    "https://c.bing.com",
    ...(posthogOrigin ? [posthogOrigin] : []),
    "https://*.i.posthog.com",
    "https://vitals.vercel-insights.com",
    "https://va.vercel-scripts.com",
    "https://challenges.cloudflare.com",
    "https://api.razorpay.com",
    ...(isDev ? ["ws://localhost:4400", "ws://127.0.0.1:4400"] : []),
  ];
  return `connect-src ${hosts.join(" ")}`;
}

function buildCsp(nonce: string, reportUri: string, isFrameExempt: boolean = false): string {
  const isDev = process.env.NODE_ENV === "development";
  // For auth callback routes (email confirmation), allow framing since email clients
  // load links in embedded iframes. The X-Frame-Options header is removed, and
  // frame-ancestors is relaxed for these routes only.
  const frameAncestors = isFrameExempt 
    ? "frame-ancestors *" 
    : "frame-ancestors 'self'";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://va.vercel-scripts.com https://challenges.cloudflare.com https://checkout.razorpay.com https://www.clarity.ms${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    connectSrc(isDev),
    "frame-src 'self' https://iframe.mediadelivery.net https://challenges.cloudflare.com https://api.razorpay.com",
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    frameAncestors,
    "form-action 'self'",
    "upgrade-insecure-requests",
    `report-uri ${reportUri}`,
  ].join("; ");
}

/**
 * Rotates the Supabase session when (and only when) a session cookie is
 * present, then republishes the fresh cookies onto BOTH the downstream request
 * (so this same render sees the new token) and the outgoing response (so the
 * browser stores it).
 *
 * Never throws: a refresh failure must not break the request chain, and must
 * not be mistaken for a sign-out  -  src/lib/flow/server.ts decides that from the
 * cookie jar, not from this hint.
 */
async function refreshAuthSession(
  request: NextRequest,
  requestHeaders: Headers
): Promise<ResponseCookie[] | null> {
  if (!request.cookies.getAll().some((c) => SESSION_COOKIE_RE.test(c.name))) return null;
  const expiresAt = sessionClaims(request)?.expiresAt;
  if (expiresAt !== null && expiresAt !== undefined && expiresAt - Date.now() > SESSION_REFRESH_SKIP_WHILE_FRESH_MS) {
    return null;
  }
  try {
    const sessionResponse = await Promise.race([
      updateSession(request),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), SESSION_REFRESH_TIMEOUT_MS)),
    ]);
    if (!sessionResponse) {
      console.error("[middleware] session refresh timed out");
      return null;
    }
    const refreshed = sessionResponse.cookies.getAll();
    if (refreshed.length === 0) return null;

    // updateSession() mutates request.cookies; mirror that into the headers
    // Next.js forwards to the RSC render for this request.
    const cookieHeader = request.cookies
      .getAll()
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");
    if (cookieHeader) requestHeaders.set("cookie", cookieHeader);

    return refreshed;
  } catch (err) {
    console.error("[middleware] session refresh failed:", err instanceof Error ? err.message : String(err));
    return null;
  }
}

/**
 * JS-visible session-presence marker: the sb-* session cookie is HttpOnly
 * (unreadable from document.cookie after a password login  -  verified live
 * 2026-10-05), but the client nav gate needs to know whether a session
 * exists to decide when to refetch the role. Stamped on every response so
 * every auth path (password, OAuth, MFA) is covered without touching each
 * login flow. Clients read ONLY presence  -  never a token.
 */
function stampSessionMarker(response: NextResponse, request: NextRequest): NextResponse {
  const hasSession = request.cookies.getAll().some((c) => SESSION_COOKIE_RE.test(c.name));
  const marker = request.cookies.get(SESSION_MARKER_COOKIE);
  if (hasSession && !marker) {
    response.cookies.set(SESSION_MARKER_COOKIE, "1", {
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });
  } else if (!hasSession && marker) {
    response.cookies.set(SESSION_MARKER_COOKIE, "", { expires: new Date(0), path: "/" });
  }
  return response;
}

/**
 * Second-factor state for the session on this request.
 *
 *   required       -  a factor is active, refuse
 *   not-required   -  no factor, admit
 *   undecidable    -  Supabase ANSWERED and the answer was unusable (RPC missing,
 *                   grant revoked, no profile row). Refusing is the point: an
 *                   ignored error here is a silent, permanent bypass.
 *   unreachable    -  no answer at all (env unset, network down, 401 for a dead
 *                   session). Admitting is the point: the request cannot get
 *                   anywhere without a working session, and 403-ing on a Supabase
 *                   blip would take the whole API down with it.
 */
type MfaGate = "required" | "not-required" | "undecidable" | "unreachable";

const SESSION_CHUNK_RE = /^sb-.*-auth-token(?:\.(\d+))?$/;
const BASE64_COOKIE_PREFIX = "base64-";

function decodeBase64Url(value: string): string {
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const bytes = Uint8Array.from(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Identity of the signed-in account, read locally out of the Supabase session
 * cookie: `sub` to bind the MFA tickets to, `iat` to bind the no-factor proof
 * to one session, `exp` to tell whether the session refresh has anything left to
 * rotate. Nothing here authorises anything on its own  -  the signature is checked
 * by Supabase on the way in and again inside `requireAuth`  -  it only tells the
 * gate WHICH account the tickets must belong to.
 */
function sessionClaims(request: NextRequest): { userId: string; issuedAt: number; accessToken: string; expiresAt: number | null } | null {
  const chunks: Array<{ index: number; value: string }> = [];
  for (const cookie of request.cookies.getAll()) {
    const match = cookie.name.match(SESSION_CHUNK_RE);
    if (match) chunks.push({ index: match[1] ? Number(match[1]) : 0, value: cookie.value });
  }
  if (chunks.length === 0) return null;
  chunks.sort((a, b) => a.index - b.index);

  let accessToken: unknown;
  try {
    let raw = chunks.map((c) => c.value).join("");
    if (raw.startsWith(BASE64_COOKIE_PREFIX)) raw = decodeBase64Url(raw.slice(BASE64_COOKIE_PREFIX.length));
    accessToken = (JSON.parse(raw) as { access_token?: unknown }).access_token;
  } catch {
    accessToken = null;
  }
  if (typeof accessToken !== "string") return null;

  const segments = accessToken.split(".");
  if (segments.length !== 3) return null;
  let claims: { sub?: unknown; iat?: unknown; exp?: unknown };
  try {
    claims = JSON.parse(decodeBase64Url(segments[1])) as { sub?: unknown; iat?: unknown; exp?: unknown };
  } catch {
    return null;
  }
  if (typeof claims.sub !== "string" || claims.sub.length === 0) return null;
  return {
    userId: claims.sub,
    issuedAt: typeof claims.iat === "number" ? claims.iat : 0,
    accessToken,
    expiresAt: typeof claims.exp === "number" ? claims.exp * 1000 : null,
  };
}

/**
 * Live factor state for the caller's own session. The request is made with the
 * user's access token so `auth.uid()` inside get_my_mfa_state() scopes the
 * answer to them  -  no service-role read, no way to ask about another account.
 */
async function mfaGateFor(accessToken: string): Promise<MfaGate> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return "unreachable";

  let res: Response;
  try {
    res = await fetch(`${url}/rest/v1/rpc/get_my_mfa_state`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: "{}",
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    return "unreachable";
  }
  // A dead session gets no state and no API route either  -  let it 401 at the route.
  if (res.status === 401 || res.status === 403) return "unreachable";
  if (!res.ok) return "undecidable";

  let rows: unknown;
  try {
    rows = await res.json();
  } catch {
    return "undecidable";
  }
  if (!Array.isArray(rows) || rows.length === 0 || typeof rows[0] !== "object" || rows[0] === null) {
    return "undecidable";
  }
  const state = rows[0] as { totpEnabled?: unknown; emailOtpEnabled?: unknown };
  return state.totpEnabled === true || state.emailOtpEnabled === true ? "required" : "not-required";
}

/**
 * Resolve every second-factor ticket on the request at once. A misconfigured
 * MFA_SIGNING_SECRET must not take the API down, so a throw degrades to "no
 * ticket answered" and the live read below still decides.
 */
async function readGateTickets(
  request: NextRequest,
  claims: { userId: string; issuedAt: number }
): Promise<{ verified: boolean; pending: boolean; cached: boolean }> {
  const none = { verified: false, pending: false, cached: false };
  try {
    const verified = await verifyTicket(request.cookies.get(MFA_VERIFIED_COOKIE)?.value, claims.userId);
    if (verified) return { ...none, verified: true, cached: true };
    const pending = await verifyTicket(request.cookies.get(MFA_PENDING_COOKIE)?.value, claims.userId);
    if (pending) return { ...none, pending: true };
    const cached = await verifyNotRequiredTicket(
      request.cookies.get(MFA_NOT_REQUIRED_COOKIE)?.value,
      claims.userId,
      claims.issuedAt
    );
    return { ...none, cached };
  } catch {
    return none;
  }
}

/** Cookie-mirror half of the single exit point. */
function respondBase(response: NextResponse, authCookies: ResponseCookie[] | null): NextResponse {
  if (authCookies) {
    for (const cookie of authCookies) response.cookies.set(cookie);
  }
  return response;
}

export async function middleware(request: NextRequest) {
  // Per-request id FIRST: it scopes the timing store, and it must exist before
  // anything can be measured. Nothing about timing is stored on the module.
  const rid = crypto.randomUUID();

  // Opt-in phase timing. OFF unless SERVER_TIMING_ALLOWED is set AND the request
  // carries `x-gn-timing: 1`; the client's own header is stripped below and the
  // render pass is enabled by the internal flag this sets, so an unauthenticated
  // caller can neither turn it on nor read another request's numbers.
  const timing = edgeTiming(rid, request.headers);
  timing?.mark("mw_enter", "middleware entry");

  // Single exit funnel: every return below goes through respond(), which
  // mirrors refreshed auth cookies AND stamps the session marker.
  const respond = (response: NextResponse, authCookies: ResponseCookie[] | null) => {
    const stamped = stampSessionMarker(respondBase(response, authCookies), request);
    if (timing) {
      timing.mark("mw_total", "middleware entry to response");
      const st = timing.header();
      if (st) stamped.headers.set("Server-Timing", st);
      // No request-id echo here: every exit path already stamps `x-gn-rid`,
      // which is the correlation key for the render-side log line.
    }
    return stamped;
  };

  const requestHeaders = new Headers(request.headers);
  sanitizeTimingHeaders(requestHeaders, timing != null);
  requestHeaders.set("x-gn-rid", rid);
  // x-pathname stamp: server components (requireAuth in src/lib/routes.ts)
  // redirect back to the originally requested page after login. The search
  // string rides along, because a landing page selected by query string
  // (?intent=creator) has to survive that hop; every consumer normalizes the
  // path itself before making a routing decision.
  requestHeaders.set("x-pathname", request.nextUrl.pathname + request.nextUrl.search);

  // Per-request CSP nonce. Next.js reads the CSP from the REQUEST header and
  // stamps the nonce onto its own <script> tags; the browser reads the same
  // policy from the RESPONSE header. This lets script-src drop 'unsafe-inline'.
  const nonce = btoa(crypto.randomUUID());
  requestHeaders.set("x-nonce", nonce);
  // CSP-1 fix: embed a short-lived HMAC token in the report-uri so the
  // csp-report endpoint can rate-limit on a non-spoofable fingerprint. The
  // browser CSP reporter POSTs to this exact URI (token included), so a client
  // that can only forge headers (e.g. XFF rightmost) cannot rotate its rate
  // bucket  -  minting a fresh token requires the server secret. Falls back to
  // the bare URI when CSP_REPORT_HMAC_KEY is unset (dev), preserving today's
  // ipKey-only behavior in that case.
  const cspReportUri = await buildCspReportUri(request.nextUrl.origin);
  // Auth callback routes need relaxed CSP (frame-ancestors *) to support
  // email clients that load links in embedded iframes.
  const { pathname } = request.nextUrl;
  const isAuthCallback = pathname.startsWith("/auth/callback");
  const csp = buildCsp(nonce, cspReportUri, isAuthCallback);
  requestHeaders.set("Content-Security-Policy", csp);

  const key = ipKey(request);
  const maintenanceP = maintenanceEnabled();
  const rateLimitP = rateLimit({ key: `proxy:${key}`, ...PROXY });
  timing?.mark("mw_guards_started", "maintenance + rate limit issued");

  // Refresh before anything else reads cookies, so downstream server
  // components in THIS request see a valid token.
  let authCookies = await refreshAuthSession(request, requestHeaders);
  timing?.mark("mw_session_refresh", "updateSession (skipped when the token is fresh)");

  if (request.method === "OPTIONS") {
    if (!allowedOrigin(request)) {
      return respond(new NextResponse(null, { status: 403, headers: { "x-gn-rid": rid } }), authCookies);
    }
    const ok = NextResponse.next({ request: { headers: requestHeaders } });
    ok.headers.set("x-gn-rid", rid);
    return respond(ok, authCookies);
  }

  // Route-specific policy. The global proxy limit above is a broad abuse
  // ceiling; this is the action-aware limit for the exact route + method.
  // Resolution starts here (cached for 30s) and the consume runs in parallel
  // with the global limit below, so the common path pays no extra latency.
  const routeMatch = pathname.startsWith("/api/")
    ? matchRoute("main", pathname, request.method)
    : null;
  const routePolicyP = routeMatch
    ? resolveMainPolicy(routeMatch.definition.key, request.method).catch((err) => {
        console.error(
          "[middleware] main rate-limit policy resolution failed:",
          err instanceof Error ? err.message : String(err)
        );
        return null;
      })
    : Promise.resolve(null);

  // "/" renders the feed directly (src/app/page.tsx) instead of 308-redirecting
  // to /feed. Do NOT reintroduce that redirect: /feed still serves the same feed,
  // and pairing it with the 308 browsers already have cached for "/" would loop
  // old clients between the two URLs forever.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const target = adminRedirectTarget(request);
    if (target) {
      // 307 keeps the method; no-store so a mis-set env cannot be cached.
      const redirect = NextResponse.redirect(target, 307);
      redirect.headers.set("Cache-Control", "no-store");
      redirect.headers.set("x-gn-rid", rid);
      return respond(redirect, authCookies);
    }
    // No safe target configured: fall through to normal handling (404 today).
  }

  if (pathname.startsWith("/api/")) {
    if (!allowedOrigin(request)) {
      return respond(
        NextResponse.json(
          { error: { code: "FORBIDDEN_ORIGIN", message: "Cross-origin requests are not allowed" } },
          { status: 403, headers: { "x-gn-rid": rid } }
        ),
        authCookies
      );
    }
    if (await maintenanceP) {
      return respond(
        NextResponse.json(
          { error: { code: "MAINTENANCE", message: "Getnayi is temporarily unavailable" } },
          { status: 503, headers: { "Retry-After": "3600", "x-gn-rid": rid } }
        ),
        authCookies
      );
    }

    // Second factor on the API surface. A password-verified session is not a
    // signed-in session while a factor is active, and NO route handler reads the
    // verified ticket  -  src/lib/flow/server.ts only guards page navigation. This
    // gate is therefore the whole of the API-side second-factor enforcement:
    // without it a stolen `sb-*` cookie (or a password-only attacker once the
    // pending ticket has expired) reaches POST /api/auth/change-password,
    // /api/me/export and the rest.
    //
    // The condition is "no verified ticket", NOT "a pending ticket is present".
    // Gating on presence expired 10 minutes after sign-in and never fired at all
    // for a session that arrived without one.
    const exempt = pathname.startsWith("/api/auth/mfa") || pathname.startsWith("/api/flow/");
    const claims = exempt ? null : sessionClaims(request);
    if (claims) {
      const tickets = await readGateTickets(request, claims);
      let gate: MfaGate;
      if (tickets.verified || tickets.cached) {
        gate = "not-required";
      } else if (tickets.pending) {
        gate = "required";
      } else {
        gate = await mfaGateFor(claims.accessToken);
        if (gate === "not-required") {
          // Amortise the read. Bound to this exact token, so it cannot outlive
          // a refresh or be carried into a later login.
          const proof: ResponseCookie = {
            name: MFA_NOT_REQUIRED_COOKIE,
            value: await mintNotRequiredTicket(MFA_NOT_REQUIRED_TTL_SECONDS, claims.userId, claims.issuedAt),
            ...MFA_COOKIE_BASE,
            maxAge: MFA_NOT_REQUIRED_TTL_SECONDS,
          };
          if (authCookies) authCookies.push(proof);
          else authCookies = [proof];
        }
      }
      if (gate !== "not-required") {
        return respond(
          NextResponse.json(
            { error: { code: "MFA_REQUIRED", message: "Two-factor verification required" } },
            { status: 403, headers: { "x-gn-rid": rid } }
          ),
          authCookies
        );
      }
    }
  }

  if (!pathname.startsWith("/api/") && pathname !== "/maintenance" && !ASSET_EXT_RE.test(pathname)) {
    if (await maintenanceP) {
      const rewrite = NextResponse.rewrite(new URL("/maintenance", request.url), {
        request: { headers: requestHeaders },
        headers: { "x-gn-rid": rid, "Retry-After": "3600" },
      });
      return respond(rewrite, authCookies);
    }
  }

  // Consume the route-specific bucket in parallel with the global one. A
  // `user`/`admin` policy needs the session subject; it is taken from the
  // verified access token via `verifyAccessTokenSubject()` - NOT from the
  // unverified cookie decode that `sessionClaims()` returns - so a forged
  // cookie cannot pick its own bucket. Verification is skipped entirely for
  // `ip`/`global` policies, which never read the subject. A guest (or an
  // unverifiable token) falls back to the trusted IP, so a missing subject can
  // never escape the limit and can never widen it.
  const routeLimitP = (async () => {
    if (!routeMatch) return null;
    const policy = await routePolicyP;
    if (!policy) return null;
    const needsSubject = policy.scope === "user" || policy.scope === "admin";
    const claims = needsSubject ? sessionClaims(request) : null;
    const userId =
      claims?.accessToken ? await verifyAccessTokenSubject(claims.accessToken) : null;
    const bucket = mainBucketKey(routeMatch.definition.key, request.method, policy.scope, {
      ip: key,
      userId,
    });
    const outcome = await rateLimit({
      key: bucket,
      limit: policy.limit,
      windowMs: policy.windowMs,
    });
    return { policy, outcome };
  })().catch((err) => {
    console.error(
      "[middleware] main rate-limit consume failed:",
      err instanceof Error ? err.message : String(err)
    );
    return null;
  });

  const [result, routeLimit] = await Promise.all([rateLimitP, routeLimitP]);
  timing?.mark("mw_ratelimit_resolved", "rate limit verdict");
  if (!result.ok) {
    await logSecurityEvent(
      "rate_limit_blocked",
      "main",
      key,
      {
        path: pathname.slice(0, 120),
        method: request.method,
        ua: (request.headers.get("user-agent") ?? "").slice(0, 200),
      },
      PROXY.windowMs
    );
    const blocked = rateLimitedResponse(result.retryAfterMs ?? PROXY.windowMs);
    blocked.headers.set("x-gn-rid", rid);
    return respond(blocked, authCookies);
  }

  if (routeMatch && routeLimit && !routeLimit.outcome.ok) {
    const { policy, outcome } = routeLimit;
    await logSecurityEvent(
      "rate_limit_blocked",
      "main",
      key,
      {
        path: pathname.slice(0, 120),
        method: request.method,
        routeKey: routeMatch.definition.key,
        limit: policy.limit,
        windowMs: policy.windowMs,
        scope: policy.scope,
        ua: (request.headers.get("user-agent") ?? "").slice(0, 200),
      },
      policy.windowMs
    );
    const blocked = rateLimitedResponse(outcome.retryAfterMs ?? policy.windowMs);
    applyRateLimitHeaders(blocked, policy, "main", routeMatch.definition.key, request.method);
    blocked.headers.set("x-gn-rid", rid);
    return respond(blocked, authCookies);
  }

  if (wantsMarkdown(request, pathname) || wantsMarkdownFallback(request, pathname)) {
    const mdHeaders = new Headers(request.headers);
    mdHeaders.set("x-gn-rid", rid);
    mdHeaders.set("x-markdown-path", pathname);
    if (authCookies) {
      const cookieHeader = request.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; ");
      if (cookieHeader) mdHeaders.set("cookie", cookieHeader);
    }
    return respond(
      NextResponse.rewrite(new URL("/api/markdown", request.url), {
        request: { headers: mdHeaders },
        headers: { Vary: "User-Agent, Accept", "x-gn-rid": rid },
      }),
      authCookies
    );
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  if (routeMatch && routeLimit) {
    applyRateLimitHeaders(response, routeLimit.policy, "main", routeMatch.definition.key, request.method);
  }
  const existingVary = response.headers.get("Vary");
  const varyParts = new Set(
    (existingVary ? existingVary.split(",") : [])
      .map((s) => s.trim())
      .filter(Boolean)
  );
  varyParts.add("User-Agent");
  varyParts.add("Accept");
  if (!existingVary) {
    varyParts.add("rsc");
    varyParts.add("next-router-state-tree");
    varyParts.add("next-router-prefetch");
    varyParts.add("next-router-segment-prefetch");
  }
  response.headers.set("Vary", Array.from(varyParts).join(", "));
  response.headers.set("x-gn-rid", rid);
  return respond(response, authCookies);
}

export const config = {
  // SEC-016. This middleware is the last place in the MAIN app that still needs
  // SUPABASE_SERVICE_ROLE_KEY, in exactly two spots:
  //   :43  the maintenance-mode AppSetting read, and
  //   :175 via logSecurityEvent() at :686  -  the rate_limit_blocked telemetry
  //        write (security_event_log is service_role-only since SEC-012).
  //
  // Commit 5512792 removed the three HMAC-key fallbacks that shared those two
  // reads, but the service key itself still had to live in the function's
  // environment, and on the Edge runtime that environment is Vercel's
  // distributed edge network  -  contradicting the "service-role confined to
  // server code in apps/admin only" posture in AGENTS.md.
  //
  // The sanctioned alternative (an anon-readable maintenance RPC) needs a
  // migration, and shipping one that is not applied would silently disable
  // maintenance mode rather than weaken it safely  -  so it is not an option.
  // Running middleware on the Node runtime (stable in Next 15.5) removes both
  // sites from the Edge function with no behaviour change at all:
  //   - maintenanceEnabled() keeps the same read, the same 3s timeout and the
  //     same fail-streak circuit breaker, so the gate does NOT weaken;
  //   - logSecurityEvent() still awaits the RPC and still logs a drop, so
  //     telemetry does NOT fail open.
  //
  // Nothing else here depends on the Edge runtime: the graph pulls in no Node
  // builtins, and the only host APIs used (crypto.subtle, crypto.randomUUID,
  // btoa, fetch, AbortSignal.timeout, Buffer in lib/rate-limit) all exist in
  // Node 18+. The `ResponseCookie` import at the top is `import type`, so it is
  // erased at compile time and never pulls in @edge-runtime/cookies.
  runtime: "nodejs",
  matcher: [
    "/api/:path*",
    // Shipped brand assets (icons/brand/splash/social) stay out of the chain on
    // purpose: next.config.js headers() still covers them with nosniff and
    // Permissions-Policy, CSP on an asset response governs nothing (the document
    // that embeds it supplies the CSP), and they carry no session to refresh  - 
    // yet each first-open fetch was paying the maintenance read, the proxy rate
    // limit and a GoTrue round trip. Live logs showed /icons/icon-144.png
    // running this middleware.
    "/((?!_next/static|_next/image|_next/data|favicon.ico|sw\\.js|manifest\\.json|sitemap\\.xml|robots\\.txt|llms\\.txt|screenshots/|widgets/|icons/|brand/|splash/|social/|\\.well-known/)(?!api/).*)",
  ],
};
