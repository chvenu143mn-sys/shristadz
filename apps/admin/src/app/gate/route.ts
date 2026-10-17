import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ipKey, rateLimit } from "@/lib/rate-limit";

const GATE_COOKIE = "gn_admin_gate";
const TICKET_TTL_SECONDS = 24 * 60 * 60; // 24h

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

// Direct gate access: GET /gate?key=<ADMIN_ACCESS_KEY>
// Sets the gate cookie and redirects to dashboard
export async function GET(request: NextRequest) {
  const ip = ipKey(request);
  if (await isRateLimited(ip)) {
    return new NextResponse("Too many attempts", { status: 429 });
  }

  const gateKey = process.env.ADMIN_ACCESS_KEY ?? "";
  const providedKey = request.nextUrl.searchParams.get("key") ?? "";

  if (!gateKey || !providedKey || !constantTimeEqual(providedKey, gateKey)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  // Generate the gate ticket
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