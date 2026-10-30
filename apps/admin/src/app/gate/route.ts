import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ipKey, rateLimit } from "@/lib/rate-limit";
import { kvGetDel, kvSet } from "@/lib/kv";

const GATE_COOKIE = "gn_admin_gate";
const TICKET_TTL_SECONDS = 24 * 60 * 60; // 24h
const TOKEN_TTL_SECONDS = 120;
const TOKEN_PREFIX = "gate:unlock:";

const GATE_ATTEMPT_LIMIT = { limit: 10, windowMs: 10 * 60 * 1000 } as const;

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

async function isRateLimited(ip: string): Promise<boolean> {
  const rl = await rateLimit({ key: `gate:attempt:ip:${ip}`, ...GATE_ATTEMPT_LIMIT });
  return !rl.ok;
}

async function issueCookie(request: NextRequest, ip: string): Promise<NextResponse> {
  const gateKey = (process.env.ADMIN_ACCESS_KEY ?? "").trim();
  const ua = request.headers.get("user-agent") ?? "";
  const exp = Math.floor(Date.now() / 1000) + TICKET_TTL_SECONDS;
  const uaHash = await sha256Hex(ua);
  const sig = await hmacHex(gateKey, `${exp}.${uaHash}`);
  const ticket = `${exp}.${uaHash}.${sig}`;

  const res = NextResponse.redirect(new URL("/dashboard", request.nextUrl.origin));
  res.cookies.set(GATE_COOKIE, ticket, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TICKET_TTL_SECONDS,
  });

  try {
    const adminClient = createAdminClient();
    await adminClient.from("admin_audit_log").insert({
      admin_id: null,
      action: "gate_unlock",
      ip,
      resource_type: "gate",
    });
  } catch (err) {
    console.error("[gate] audit log insert failed", err);
  }

  return res;
}

// Step 1 of the unlock: POST /gate with `Authorization: Bearer <ADMIN_ACCESS_KEY>`.
// The key is read from the header only  -  it never appears in a URL (AGENTS.md).
// Verifying it mints a single-use, UA-bound, 120s token and 303s to
// /gate?token=<token>, whose GET consumes the token and sets the gate cookie.
export async function POST(request: NextRequest) {
  const ip = ipKey(request);
  if (await isRateLimited(ip)) {
    return new NextResponse("Too many attempts", { status: 429 });
  }

  const gateKey = (process.env.ADMIN_ACCESS_KEY ?? "").trim();
  const auth = request.headers.get("authorization") ?? "";
  const providedKey = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";

  if (!gateKey || !providedKey || !constantTimeEqual(providedKey, gateKey)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const token = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  const uaHash = await sha256Hex(request.headers.get("user-agent") ?? "");
  await kvSet(`${TOKEN_PREFIX}${token}`, uaHash, TOKEN_TTL_SECONDS);

  return NextResponse.redirect(new URL(`/gate?token=${token}`, request.nextUrl.origin), 303);
}

// Step 2: GET /gate?token=<single-use> claims the token (atomic GETDEL), verifies
// the UA binding, sets the 24h gate cookie and redirects to the dashboard.
export async function GET(request: NextRequest) {
  const ip = ipKey(request);
  const token = request.nextUrl.searchParams.get("token");

  if (!token) {
    return NextResponse.redirect(new URL("/gate/unlock", request.nextUrl.origin));
  }

  if (await isRateLimited(ip)) {
    return new NextResponse("Too many attempts", { status: 429 });
  }

  const claimed = await kvGetDel(`${TOKEN_PREFIX}${token}`);
  const uaHash = await sha256Hex(request.headers.get("user-agent") ?? "");

  if (!claimed || !constantTimeEqual(claimed, uaHash)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  return issueCookie(request, ip);
}
