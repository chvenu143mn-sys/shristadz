import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";
import { sameOriginAllowed } from "@/lib/csrf";
import {
  GATE_COOKIE,
  IDLE_COOKIE,
  MFA_COOKIE,
  SESSION_COOKIE_NAMES,
  idleTimeoutMs,
  isAdminRole,
  verifyGateTicket,
  verifyMfaTicket,
} from "@/lib/gate-security";

const PUBLIC_PATHS = ["/login", "/auth/callback"];
const MFA_PATHS = ["/login/mfa"];
const API_PROXY = { limit: 120, windowMs: 60_000 } as const;

// Per-request Content-Security-Policy with a nonce (SEC-023).
//
// script-src previously shipped 'unsafe-inline' with no nonce in next.config.js,
// while the main app had already moved to a per-request nonce + strict-dynamic.
// Ported from src/middleware.ts buildCsp so an injection into an admin-rendered
// string is not automatically script execution with the operator's live sb-*
// session. Next.js reads the policy from the REQUEST header (to stamp the nonce
// onto its own <script> tags) and the browser reads the same policy from the
// RESPONSE header.
//
// style-src keeps 'unsafe-inline': Tailwind injects <style> at runtime, so
// noncing styles would break every page. Script execution stays nonce-gated, so
// inline styles cannot execute code.
function buildCsp(nonce: string, isHttpLocal = false): string {
  const isDev = process.env.NODE_ENV === "development";
  const upgrade = isHttpLocal ? "" : "upgrade-insecure-requests";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com",
    "frame-src 'self' https://challenges.cloudflare.com",
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'self'",
    "form-action 'self'",
    upgrade,
  ]
    .filter(Boolean)
    .join("; ");
}

// CSP for /gate/*. Those routes are prerendered at build time, so the HTML can
// never carry the per-request nonce minted below. A nonce policy makes browsers
// ignore 'self', so every script tag was blocked and the unlock form never
// hydrated  -  the page rendered but accepted no input. These routes expose no
// user data and render no untrusted strings, so a nonce-less policy is safe here;
// every authenticated route keeps the strict nonce CSP from buildCsp().
const GATE_CSP = (isHttpLocal = false): string => {
  const upgrade = isHttpLocal ? "" : "upgrade-insecure-requests";
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com",
    "frame-src 'self' https://challenges.cloudflare.com",
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'self'",
    "form-action 'self'",
    upgrade,
  ]
    .filter(Boolean)
    .join("; ");
};

export async function proxy(request: NextRequest) {
  const { pathname, origin } = request.nextUrl;

  // Per-request CSP nonce (SEC-023). Next.js stamps `nonce` onto the <script>
  // tags it injects, but only when the policy is present on the forwarded
  // REQUEST headers  -  so the nonce is minted once here and used on both sides.
  const nonce = btoa(crypto.randomUUID());
  const isHttpLocal = request.nextUrl.protocol === "http:";
  const csp = buildCsp(nonce, isHttpLocal);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const next = (): NextResponse => NextResponse.next({ request: { headers: requestHeaders } });
  const withCsp = (res: NextResponse): NextResponse => {
    res.headers.set("Content-Security-Policy", csp);
    return res;
  };

  if (!process.env.ADMIN_ACCESS_KEY && process.env.NODE_ENV === "production") {
    return withCsp(new NextResponse("Service unavailable", { status: 503 }));
  }

  if (pathname.startsWith("/api") && request.method !== "OPTIONS") {
    const key = ipKey(request);
    const result = await rateLimit({ key: `proxy:${key}`, ...API_PROXY });
    if (!result.ok) {
      await logSecurityEvent(
        "rate_limit_blocked",
        "admin",
        key,
        { path: pathname.slice(0, 120), method: request.method },
        API_PROXY.windowMs
      );
      return withCsp(rateLimitedResponse(result.retryAfterMs ?? API_PROXY.windowMs));
    }
  }

  if (request.method === "OPTIONS") {
    return withCsp(NextResponse.next());
  }

  // The unlock link itself must be reachable without the gate cookie.
  if (pathname.startsWith("/gate")) {
    const res = NextResponse.next();
    res.headers.set("Content-Security-Policy", GATE_CSP(isHttpLocal));
    return res;
  }

  if (process.env.ADMIN_ACCESS_KEY) {
    const ticket = request.cookies.get(GATE_COOKIE)?.value;
    const valid = ticket
      ? await verifyGateTicket(ticket, request.headers.get("user-agent") ?? "")
      : false;
    if (!valid) {
      await logSecurityEvent(
        "gate_failed",
        "admin",
        ipKey(request),
        { path: pathname.slice(0, 120), ua: (request.headers.get("user-agent") ?? "").slice(0, 200) }
      );
      // Hide the app entirely - it looks like the domain doesn't host it.
      // no-store: the negative response must never be cached (CDN or browser),
      // so a ticket unlock takes effect immediately on the same client.
      return withCsp(
        new NextResponse("Not found", {
          status: 404,
          headers: {
            "X-Robots-Tag": "noindex, nofollow",
            "Cache-Control": "no-store, no-cache, must-revalidate",
            Pragma: "no-cache",
          },
        })
      );
    }
  }

  // Origin enforcement runs AFTER the gate: an unauthenticated cross-origin
  // probe must get the same uniform 404 as any other anonymous request, so the
  // admin API cannot be fingerprinted by a 403. A gate-authenticated
  // cross-origin caller still gets a clear 403 (no ACAO anywhere).
  if (pathname.startsWith("/api") && request.method !== "OPTIONS") {
    const originHeader = request.headers.get("origin");
    const host = request.headers.get("host");
    const allowlist = process.env.CORS_ALLOWED_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];
    const sameOrigin = sameOriginAllowed({
      origin: originHeader,
      host,
      method: request.method,
      secFetchSite: request.headers.get("sec-fetch-site"),
      allowlist,
    });
    if (!sameOrigin) {
      return withCsp(
        NextResponse.json(
          { error: { code: "FORBIDDEN_ORIGIN", message: "Cross-origin requests are not allowed" } },
          { status: 403 }
        )
      );
    }
  }

  if (pathname === "/") {
    return withCsp(NextResponse.redirect(new URL("/dashboard", origin)));
  }
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return withCsp(next());
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    if (process.env.NODE_ENV === "production") {
      return withCsp(new NextResponse("Service unavailable", { status: 503 }));
    }
    return withCsp(next());
  }

  let response = next();
  // Cookies this proxy sets itself. A Supabase `setAll` (a token refresh during
  // the User role query below) rebuilds `response` from scratch, so anything
  // written straight onto the current object is discarded  -  and an idle stamp
  // that never reaches the browser silently disarms the 8h timeout. Replaying
  // this list on every rebuild makes the stamp survive reassignment.
  const proxyCookies: Array<{ name: string; value: string; options: CookieOptions }> = [];
  const supabase = createServerClient(
    supabaseUrl,
    supabaseAnonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = next();
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
          proxyCookies.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // API routes must never be answered with an HTML redirect: a 307 to /login
  // is a 200 HTML page to `fetch`, so `res.ok` is true and the client reports a
  // mutation that never ran as successful. Every unauthenticated API request
  // gets a JSON 401 instead; page routes keep the /login redirect.
  const isApiRoute = pathname.startsWith("/api");
  const denyApi = (code: string, message: string, status = 401) =>
    withCsp(NextResponse.json({ error: { code, message } }, { status }));

  if (!user) {
    if (isApiRoute) return denyApi("UNAUTHORIZED", "Session expired. Sign in to the admin panel again.");
    return withCsp(NextResponse.redirect(new URL("/login", origin)));
  }

  const { data: userData } = await supabase
    .from("User")
    .select("role, isAdmin, totpEnabled")
    .eq("id", user.id)
    .maybeSingle();

  if (!isAdminRole(userData)) {
    if (isApiRoute) return denyApi("FORBIDDEN", "Admin access required.", 403);
    const mainSite = process.env.NEXT_PUBLIC_MAIN_SITE_URL ?? "https://getnayi.com";
    return withCsp(NextResponse.redirect(new URL(mainSite, origin)));
  }

  // Mandatory MFA: admins must have TOTP enrolled before using the panel.
  // The /security page stays reachable so enrollment can be completed; without
  // this gate a hijacked session could permanently skip the second factor.
  const mfaSetupPaths = ["/security", "/login", "/login/mfa"];
  if (!userData?.totpEnabled && !mfaSetupPaths.some((p) => pathname.startsWith(p))) {
    if (isApiRoute) return denyApi("MFA_SETUP_REQUIRED", "Enrol a second factor before using the admin API.");
    return withCsp(NextResponse.redirect(new URL("/security", origin)));
  }

  // MFA gate: admins with TOTP enabled must hold a valid verified cookie
  // before reaching anything outside the challenge pages.
  if (userData?.totpEnabled) {
    const mfaTicket = request.cookies.get(MFA_COOKIE)?.value;
    const mfaOk = mfaTicket ? await verifyMfaTicket(mfaTicket, user.id) : false;
    if (!mfaOk && !MFA_PATHS.some((p) => pathname.startsWith(p))) {
      if (isApiRoute) return denyApi("MFA_REQUIRED", "Second-factor verification required.");
      return withCsp(NextResponse.redirect(new URL("/login/mfa", origin)));
    }
  }

  // Optional Supabase Auth AAL step-up. Off by default: SHRISTY's existing
  // custom TOTP remains the primary factor. When explicitly enabled, a panel
  // request also needs aal2 from Supabase Auth; /security stays reachable for
  // enrollment so a not-yet-enrolled admin is never locked out.
  if (process.env.ADMIN_AAL_ENFORCE === "1") {
    const { data: aal, error: aalError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aalError || aal?.currentLevel !== "aal2") {
      if (!mfaSetupPaths.some((p) => pathname.startsWith(p))) {
        if (isApiRoute) return denyApi("MFA_REQUIRED", "AAL2 step-up required.");
        return withCsp(NextResponse.redirect(new URL("/security", origin)));
      }
    }
  }

  // Idle timeout: after ADMIN_IDLE_TIMEOUT_SECONDS without activity, the
  // session is ended (auth + admin cookies cleared) and the admin must sign in
  // again.
  const now = Date.now();
  const lastActive = Number(request.cookies.get(IDLE_COOKIE)?.value ?? 0);
  if (lastActive && now - lastActive > idleTimeoutMs()) {
    if (isApiRoute) {
      const idleApi = denyApi("SESSION_IDLE_TIMEOUT", "Session ended after inactivity.");
      for (const cookie of request.cookies.getAll()) {
        if (cookie.name.startsWith("sb-") || (SESSION_COOKIE_NAMES as readonly string[]).includes(cookie.name)) {
          idleApi.cookies.delete(cookie.name);
        }
      }
      return idleApi;
    }
    const idleRes = NextResponse.redirect(new URL("/login", origin));
    for (const cookie of request.cookies.getAll()) {
      if (cookie.name.startsWith("sb-") || (SESSION_COOKIE_NAMES as readonly string[]).includes(cookie.name)) {
        idleRes.cookies.delete(cookie.name);
      }
    }
    return withCsp(idleRes);
  }
  const idleStamp = {
    name: IDLE_COOKIE,
    value: String(now),
    options: {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    },
  };
  proxyCookies.push(idleStamp);
  response.cookies.set(idleStamp.name, idleStamp.value, idleStamp.options);

  return withCsp(response);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.json|robots\\.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|css|js|woff2?|json|txt|ico)$).*)"],
};
