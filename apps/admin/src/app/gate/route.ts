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

function kvConfigured(): boolean {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  return Boolean(url && token);
}

function signUnlockToken(gateKey: string, exp: number, nonce: string, uaHash: string): Promise<string> {
  return hmacHex(gateKey, `unlock.${exp}.${nonce}.${uaHash}`);
}

/**
 * Relative 303. Building the redirect from `request.nextUrl.origin` breaks on
 * Vercel whenever the request is served from the deployment host instead of
 * the custom domain: the browser then lands on a different origin, so the gate
 * cookie set on that hop is not sent to admin.getnayi.com and /dashboard 404s.
 * A relative Location is resolved against the URL the browser actually used.
 */
function seeOther(path: string): NextResponse {
  return new NextResponse(null, {
    status: 303,
    headers: {
      Location: path,
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}

async function issueCookie(request: NextRequest, ip: string): Promise<NextResponse> {
  const gateKey = (process.env.ADMIN_ACCESS_KEY ?? "").trim();
  const ua = request.headers.get("user-agent") ?? "";
  const exp = Math.floor(Date.now() / 1000) + TICKET_TTL_SECONDS;
  const uaHash = await sha256Hex(ua);
  const sig = await hmacHex(gateKey, `${exp}.${uaHash}`);
  const ticket = `${exp}.${uaHash}.${sig}`;

  const res = seeOther("/dashboard");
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
// Verifying it mints a short-lived, UA-bound token and 303s to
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

  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const nonce = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  const exp = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
  const uaHash = await sha256Hex(request.headers.get("user-agent") ?? "");
  const sig = await signUnlockToken(gateKey, exp, nonce, uaHash);
  const token = `${exp}.${nonce}.${uaHash}.${sig}`;

  // Optional single-use enforcement. Only meaningful when a shared store exists:
  // the memory fallback in kv.ts is per-instance, so on Vercel the GET that
  // follows would hit a different lambda and never see this key.
  if (kvConfigured()) {
    await kvSet(`${TOKEN_PREFIX}${token}`, uaHash, TOKEN_TTL_SECONDS);
  }

  return seeOther(`/gate?token=${encodeURIComponent(token)}`);
}

// Step 2: GET /gate?token=<signed> verifies the signature, expiry and UA
// binding, sets the 24h gate cookie and redirects to the dashboard. The token is
// self-contained, so the unlock does not depend on both hops landing on the same
// serverless instance.
export async function GET(request: NextRequest) {
  const ip = ipKey(request);
  const token = request.nextUrl.searchParams.get("token");

  if (!token) {
    return seeOther("/gate/unlock");
  }

  if (await isRateLimited(ip)) {
    return new NextResponse("Too many attempts", { status: 429 });
  }

  const parts = token.split(".");
  if (parts.length !== 4) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const [exp, nonce, uaHash, sig] = parts;
  if (!/^\d+$/.test(exp) || !/^[0-9a-f]+$/.test(nonce) || !/^[0-9a-f]+$/.test(uaHash)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  if (Number(exp) <= Math.floor(Date.now() / 1000)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const gateKey = (process.env.ADMIN_ACCESS_KEY ?? "").trim();
  if (!gateKey) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const expected = await signUnlockToken(gateKey, Number(exp), nonce, uaHash);
  if (!constantTimeEqual(expected, sig)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const currentUaHash = await sha256Hex(request.headers.get("user-agent") ?? "");
  if (!constantTimeEqual(currentUaHash, uaHash)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  if (kvConfigured()) {
    const claimed = await kvGetDel(`${TOKEN_PREFIX}${token}`);
    if (!claimed) {
      return new NextResponse("Unauthorized", { status: 401 });
    }
  }

  return issueCookie(request, ip);
}
