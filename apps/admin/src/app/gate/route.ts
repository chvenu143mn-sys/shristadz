import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { kvDel, kvGet, kvSetNX } from "@/lib/kv";
import { ipKey, rateLimit } from "@/lib/rate-limit";

const GATE_COOKIE = "gn_admin_gate";
const TICKET_TTL_SECONDS = 24 * 60 * 60; // 24h - the ticket is short-lived by design

// Gate attempt throttle (5 unlock attempts per 10 min per IP) via the shared
// rate-limit store (Upstash when configured, memory fallback). A module-level
// Map would be per-instance on serverless and trivially bypassed by fanning
// requests across instances.
const GATE_ATTEMPT_LIMIT = { limit: 5, windowMs: 10 * 60 * 1000 } as const;

// One-time unlock tokens (5-minute TTL). Stored in shared KV so a token
// minted on one serverless instance can be claimed on another. The value
// holds the ticket path for audit symmetry with the previous Map shape.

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

// Same trust order session.ts / proxy.ts use (ee90b56): x-real-ip, then
// x-vercel-forwarded-for, then the RIGHTMOST X-Forwarded-For hop. The leftmost
// entry is client-controlled, so keying the ADMIN_ACCESS_KEY lockout on it gave
// a fresh bucket per spoofed request. Unresolvable headers coalesce into one
// "unknown" bucket, so the ceiling fails closed rather than lifting.
async function isRateLimited(ip: string): Promise<boolean> {
  const rl = await rateLimit({ key: `gate:attempt:ip:${ip}`, ...GATE_ATTEMPT_LIMIT });
  return !rl.ok;
}

// Generate a secure one-time token ID
async function generateTokenId(): Promise<string> {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return [...arr].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Secret unlock endpoint: POST /gate with Authorization: Bearer <ADMIN_ACCESS_KEY>
// This avoids putting the secret in URL query parameters which can be logged.
// Returns a one-time token that must be exchanged for a gate cookie at /gate?token=<token>
export async function POST(request: NextRequest) {
  const ip = ipKey(request);
  if (await isRateLimited(ip)) {
    return new NextResponse("Too many attempts", { status: 429 });
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const providedKey = bearerMatch ? bearerMatch[1] : "";
  const gateKey = process.env.ADMIN_ACCESS_KEY ?? "";

  if (!gateKey || !providedKey || !constantTimeEqual(providedKey, gateKey)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const tokenId = await generateTokenId();

  // Single-use, 5 minutes. kvSetNX also guards double-mint collisions.
  const claimed = await kvSetNX(`gate:token:${tokenId}`, `/gate?token=${tokenId}`, 300);
  if (!claimed) {
    return new NextResponse("Try again", { status: 500 });
  }

  // Audit log
  try {
    const adminClient = createAdminClient();
    await adminClient.from("admin_audit_log").insert({
      admin_id: null,
      action: "gate_token_generated",
      ip,
      resource_type: "gate",
    });
  } catch (err) {
    console.error("[gate] audit log insert failed", err);
  }

  // Return the token path - this can be followed via a browser redirect
  // or programmatically via fetch with credentials: 'include'
  const url = new URL("/gate?token=" + tokenId, request.nextUrl.origin);
  return NextResponse.redirect(url, 303);
}

// Claim the gate cookie using a one-time token
export async function GET(request: NextRequest) {
  const ip = ipKey(request);
  const token = request.nextUrl.searchParams.get("token") ?? "";
  
  if (!token) {
    return new NextResponse("Missing token", { status: 400 });
  }

  const pending = await kvGet(`gate:token:${token}`);
  if (!pending) {
    return new NextResponse("Invalid or expired token", { status: 404 });
  }

  // Consume the one-time token. GET-then-DEL admits a microscopic double-claim
  // race across instances; both winners receive the identical gate cookie, so
  // the worst case is two tabs unlocking at once — not a privilege gain.
  await kvDel(`gate:token:${token}`);

  // Generate the gate ticket
  const gateKey = process.env.ADMIN_ACCESS_KEY ?? "";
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
