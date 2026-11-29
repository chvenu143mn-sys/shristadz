import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { loadFeed } from "@/features/feed/loadFeed";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    // A failed token check is NOT "signed out". Swallowing it here handed
    // loadFeed a null viewer, which both served the logged-in user an
    // unpersonalised feed and wrote that shell into the shared feed:anon cache
    // for every anonymous visitor. Let it fail loudly instead  -  same rule as
    // src/lib/session.ts "RLS/permission errors must NOT look like logout".
    const { data: { user } } = await supabase.auth.getUser();
    const rl = await rateLimit({
      key: `feed:${user?.id ?? `ip:${ipKey(request)}`}`,
      limit: 60,
      windowMs: 60_000,
    });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const params = new URLSearchParams(request.nextUrl.searchParams);
    
    // CRITICAL: Never cache authenticated/session-dependent responses
    // Anonymous users and authenticated users must get separate responses
    const response = await loadFeed(params, false, user ? { id: user.id } : null);
    
    return NextResponse.json(response, {
      headers: {
        "Cache-Control": "no-store, private",
      },
    });
  } catch (error) {
    console.error("Feed API error:", error);
    return jsonError("Failed to fetch feed", 500);
  }
}
