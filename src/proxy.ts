import { NextResponse, type NextRequest } from "next/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";

const PROXY = { limit: 300, windowMs: 60_000 } as const;

export async function proxy(request: NextRequest) {
  if (request.method === "OPTIONS") return NextResponse.next();

  const key = ipKey(request);
  const result = await rateLimit({ key: `proxy:${key}`, ...PROXY });
  if (!result.ok) {
    await logSecurityEvent(
      "rate_limit_blocked",
      "main",
      key,
      {
        path: request.nextUrl.pathname.slice(0, 120),
        method: request.method,
        ua: (request.headers.get("user-agent") ?? "").slice(0, 200),
      },
      PROXY.windowMs
    );
    return rateLimitedResponse(result.retryAfterMs ?? PROXY.windowMs);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};