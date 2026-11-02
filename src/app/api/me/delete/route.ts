import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { applyHeaders, noStoreHeaders } from "@/lib/http";

// Permanent tombstone  -  do NOT treat the "one release" note below as current.
//
// The UI now uses the account lifecycle (Settings → Account → Delete account
// → 30-day grace), so this route's original retention window (the 2026
// lifecycle migration) has long passed. It is kept on purpose, not
// temporarily: any client still calling DELETE /api/me/delete  -  an installed
// PWA on a cached bundle, a script, an old app build  -  gets an honest 410
// instead of reaching the hard-delete path and bypassing the grace period.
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
