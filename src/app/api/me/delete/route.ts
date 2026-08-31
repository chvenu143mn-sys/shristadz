import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { applyHeaders, noStoreHeaders } from "@/lib/http";

// Legacy endpoint kept for one release: the UI now uses the account
// lifecycle (Settings → Account → Delete account → 30-day grace). This route
// starts the SAME lifecycle (deletion request + grace window) instead of the
// old immediate hard delete, so any stale client calls cannot bypass the
// grace period.
export async function DELETE(request: Request) {
  const user = await requireAuth().catch(() => null);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const ip = ipKey(request);
  const rl = await rateLimit({ key: `me-delete-check:${user.id}`, limit: 20, windowMs: 3600_000 });
  if (!rl.ok) return applyHeaders(rateLimitedResponse(rl.retryAfterMs ?? 3600_000), noStoreHeaders());

  return applyHeaders(
    NextResponse.json(
      {
        ok: false,
        error: "Account deletion now runs through Settings → Account, with a 30-day grace window. Use the app flow.",
      },
      { status: 410 }
    ),
    noStoreHeaders()
  );
}
