import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";

const PUBLIC_PATHS = ["/login", "/auth/callback"];
const MFA_PATHS = ["/login/mfa"];
const API_PROXY = { limit: 120, windowMs: 60_000 } as const;
const IDLE_COOKIE = "gn_admin_last_active";
const MFA_COOKIE = "gn_admin_mfa";
const MFA_COOKIE_TTL_SECONDS = 60 * 60 * 24 * 30;
const IDLE_TIMEOUT_MS =
  (Number.parseInt(process.env.ADMIN_IDLE_TIMEOUT_SECONDS ?? "28800", 10) || 28800) * 1000;

// Secret-link gate: the admin panel only renders for a browser holding a
// short-lived, device-bound ticket issued by POST /gate (Authorization header) -> /gate?token=... . The ticket is
// `exp.<uaHash>.<sig>`  -  HMAC-SHA256(ADMIN_ACCESS_KEY, `exp.${uaHash}`)  -  so
// the raw key never leaves the server. Anyone without a valid ticket sees a
// 404; nothing about the app leaks.
const GATE_COOKIE = "gn_admin_gate";

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmacHex(key: string, message: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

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

// Ticket format: exp.<uaHash>.<sig> where sig = HMAC-SHA256(ADMIN_ACCESS_KEY, `exp.${uaHash}`).
async function verifyGateTicket(ticket: string, ua: string): Promise<boolean> {
  const gateKey = (process.env.ADMIN_ACCESS_KEY ?? "").trim();
  if (!gateKey) return false;

  const parts = ticket.split(".");
  if (parts.length !== 3) return false;
  const [exp, uaHash, sig] = parts;
  if (!/^\d+$/.test(exp)) return false;
  if (Number(exp) <= Math.floor(Date.now() / 1000)) return false;

  const expectedSig = await hmacHex(gateKey, `${exp}.${uaHash}`);
  if (!constantTimeEqual(expectedSig, sig)) return false;

  const currentUaHash = await sha256Hex(ua);
  return constantTimeEqual(currentUaHash, uaHash);
}

// MFA verified-cookie format: userId.exp.sig where sig =
// HMAC-SHA256(ADMIN_ACCESS_KEY, `userId.exp`). Same signing scheme as the gate
// ticket so the Edge proxy can validate it without node:crypto.
async function verifyMfaTicket(ticket: string, userId: string): Promise<boolean> {
  const gateKey = (process.env.ADMIN_ACCESS_KEY ?? "").trim();
  if (!gateKey) return false;

  const parts = ticket.split(".");
  if (parts.length !== 3) return false;
  const [cookieUserId, exp, sig] = parts;
  if (cookieUserId !== userId) return false;
  if (!/^\d+$/.test(exp)) return false;
  if (Number(exp) <= Math.floor(Date.now() / 1000)) return false;

  const expectedSig = await hmacHex(gateKey, `${cookieUserId}.${exp}`);
  return constantTimeEqual(expectedSig, sig);
}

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
    const sameOrigin = originHeader && host
      ? originHeader === `https://${host}` || originHeader === `http://${host}`
      : !originHeader;
    if (!sameOrigin && !allowlist.some((o) => originHeader === o)) {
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

  if (!user) {
    return withCsp(NextResponse.redirect(new URL("/login", origin)));
  }

  const { data: userData } = await supabase
    .from("User")
    .select("role, isAdmin, totpEnabled")
    .eq("id", user.id)
    .maybeSingle();

  if (!userData?.isAdmin && userData?.role !== "ADMIN") {
    const mainSite = process.env.NEXT_PUBLIC_MAIN_SITE_URL ?? "https://getnayi.com";
    return withCsp(NextResponse.redirect(new URL(mainSite, origin)));
  }

  // Mandatory MFA: admins must have TOTP enrolled before using the panel.
  // The /security page stays reachable so enrollment can be completed; without
  // this gate a hijacked session could permanently skip the second factor.
  const mfaSetupPaths = ["/security", "/login", "/login/mfa"];
  if (!userData?.totpEnabled && !mfaSetupPaths.some((p) => pathname.startsWith(p))) {
    return withCsp(NextResponse.redirect(new URL("/security", origin)));
  }

  // MFA gate: admins with TOTP enabled must hold a valid verified cookie
  // before reaching anything outside the challenge pages.
  if (userData?.totpEnabled) {
    const mfaTicket = request.cookies.get(MFA_COOKIE)?.value;
    const mfaOk = mfaTicket ? await verifyMfaTicket(mfaTicket, user.id) : false;
    if (!mfaOk && !MFA_PATHS.some((p) => pathname.startsWith(p))) {
      return withCsp(NextResponse.redirect(new URL("/login/mfa", origin)));
    }
  }

  // Idle timeout: after ADMIN_IDLE_TIMEOUT_SECONDS without activity, the
  // session is ended (auth cookies cleared) and the admin must sign in again.
  const now = Date.now();
  const lastActive = Number(request.cookies.get(IDLE_COOKIE)?.value ?? 0);
  if (lastActive && now - lastActive > IDLE_TIMEOUT_MS) {
    const idleRes = NextResponse.redirect(new URL("/login", origin));
    for (const cookie of request.cookies.getAll()) {
      if (cookie.name.startsWith("sb-")) idleRes.cookies.delete(cookie.name);
    }
    idleRes.cookies.delete(IDLE_COOKIE);
    idleRes.cookies.delete(MFA_COOKIE);
    idleRes.cookies.delete("gn_admin_mfa_pending");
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
