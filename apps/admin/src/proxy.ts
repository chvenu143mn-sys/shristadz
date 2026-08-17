import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";

const PUBLIC_PATHS = ["/login", "/auth/callback"];
const API_PROXY = { limit: 120, windowMs: 60_000 } as const;

// Secret-link gate: the admin panel only renders for a browser holding a
// short-lived, device-bound ticket issued by /gate?key=... . The ticket is
// `exp.<uaHash>.<sig>` — HMAC-SHA256(ADMIN_ACCESS_KEY, `exp.${uaHash}`) — so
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

// Ticket format: exp.<uaHash>.<sig> where sig = HMAC-SHA256(ADMIN_ACCESS_KEY, `exp.${uaHash}`).
async function verifyGateTicket(ticket: string, ua: string): Promise<boolean> {
  const gateKey = process.env.ADMIN_ACCESS_KEY;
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

export async function proxy(request: NextRequest) {
  const { pathname, origin } = request.nextUrl;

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
      return rateLimitedResponse(result.retryAfterMs ?? API_PROXY.windowMs);
    }
  }

  // The unlock link itself must be reachable without the gate cookie.
  if (pathname.startsWith("/gate")) {
    return NextResponse.next();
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
      return new NextResponse("Not found", {
        status: 404,
        headers: { "X-Robots-Tag": "noindex, nofollow" },
      });
    }
  }

  if (pathname === "/") {
    return NextResponse.redirect(new URL("/dashboard", origin));
  }
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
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
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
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
    return NextResponse.redirect(new URL("/login", origin));
  }

  const { data: userData } = await supabase
    .from("User")
    .select("role, isAdmin")
    .eq("id", user.id)
    .maybeSingle();

  if (!userData?.isAdmin && userData?.role !== "ADMIN") {
    const mainSite = process.env.NEXT_PUBLIC_MAIN_SITE_URL ?? "https://getnayi.com";
    return NextResponse.redirect(new URL(mainSite, origin));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
