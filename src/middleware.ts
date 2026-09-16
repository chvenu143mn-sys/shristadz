import { NextResponse, type NextRequest } from "next/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";

// Security + routing chain for the main app.
// Next 15 resolves src/middleware.ts ONLY (src/proxy.ts is the Next 16
// convention and is dead code here). This file merges the former proxy.ts
// security chain (maintenance gate, CORS denial, rate limit, markdown
// rewrite) with the x-pathname stamp server components rely on.

const PROXY = { limit: 300, windowMs: 60_000 } as const;
const MAINTENANCE_CACHE_MS = 30_000;
const MAINTENANCE_FAIL_CACHE_MS = 300_000; // GF-20: circuit breaker — after 2 consecutive failures, stop taxing every request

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
// is on the allowlist (CORS_ALLOWED_ORIGINS) — no default `*` is ever emitted.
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

export async function middleware(request: NextRequest) {
  const rid = crypto.randomUUID();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-gn-rid", rid);
  // x-pathname stamp: server components (requireAuth in src/lib/routes.ts)
  // redirect back to the originally requested page after login.
  requestHeaders.set("x-pathname", request.nextUrl.pathname);

  if (request.method === "OPTIONS") {
    if (!allowedOrigin(request)) {
      return new NextResponse(null, { status: 403, headers: { "x-gn-rid": rid } });
    }
    const ok = NextResponse.next({ request: { headers: requestHeaders } });
    ok.headers.set("x-gn-rid", rid);
    return ok;
  }

  const { pathname } = request.nextUrl;

  if (pathname === "/") {
    const redirect = NextResponse.redirect(new URL("/feed", request.url), 307);
    redirect.headers.set("x-gn-rid", rid);
    return redirect;
  }

  if (pathname.startsWith("/api/")) {
    if (!allowedOrigin(request)) {
      return NextResponse.json(
        { error: { code: "FORBIDDEN_ORIGIN", message: "Cross-origin requests are not allowed" } },
        { status: 403, headers: { "x-gn-rid": rid } }
      );
    }
    if (await maintenanceEnabled()) {
      return NextResponse.json(
        { error: { code: "MAINTENANCE", message: "Getnayi is temporarily unavailable" } },
        { status: 503, headers: { "Retry-After": "3600", "x-gn-rid": rid } }
      );
    }
  }

  const key = ipKey(request);
  const result = await rateLimit({ key: `proxy:${key}`, ...PROXY });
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
    return blocked;
  }

  if (wantsMarkdown(request, pathname) || wantsMarkdownFallback(request, pathname)) {
    const mdHeaders = new Headers(request.headers);
    mdHeaders.set("x-gn-rid", rid);
    mdHeaders.set("x-markdown-path", pathname);
    return NextResponse.rewrite(new URL("/api/markdown", request.url), {
      request: { headers: mdHeaders },
      headers: { Vary: "User-Agent, Accept", "x-gn-rid": rid },
    });
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });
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
  return response;
}

export const config = {
  matcher: [
    "/api/:path*",
    "/((?!_next/static|_next/image|_next/data|favicon.ico|sw\\.js|manifest\\.json|sitemap\\.xml|robots\\.txt|llms\\.txt|screenshots/|widgets/|\\.well-known/)(?!api/).*)",
  ],
};
