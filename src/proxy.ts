import { NextResponse, type NextRequest } from "next/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const PROXY = { limit: 300, windowMs: 60_000 } as const;

export async function proxy(request: NextRequest) {
  if (request.method === "OPTIONS") return NextResponse.next();

  const result = await rateLimit({ key: `proxy:${ipKey(request)}`, ...PROXY });
  if (!result.ok) {
    return rateLimitedResponse(result.retryAfterMs ?? PROXY.windowMs);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};