import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { getLegalStatusData } from "@/lib/legal";
import { isSessionCookieName } from "@/lib/cookies";

function hasSessionCookie(request: NextRequest): boolean {
  return Array.from(request.cookies.getAll()).some((c) => isSessionCookieName(c.name));
}

export async function GET(request: NextRequest) {
  try {
    if (!hasSessionCookie(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = ipKey(request);
    const rl = await rateLimit({ key: `legal-status:${ip}`, limit: 30, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const supabase = await createClient();
    const status = await getLegalStatusData(supabase);

    return NextResponse.json(
      { status },
      {
        headers: {
          "Cache-Control": "no-store, private",
        },
      }
    );
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!hasSessionCookie(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Legal status API error:", error);
    return NextResponse.json({ error: "Failed to fetch legal status" }, { status: 500 });
  }
}
