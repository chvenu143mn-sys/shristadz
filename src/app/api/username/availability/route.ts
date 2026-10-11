import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse, SEARCH } from "@/lib/rate-limit";
import { withTimeout } from "@/lib/with-timeout";
import { isReservedUsername } from "@/lib/validate";

// Must stay identical to the bound PATCH /api/me enforces: a handle this check
// calls available must be saveable, and the 3–30 handles already in the DB (and
// served by /api/users/by-username) must stay reachable.
const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

export async function GET(request: Request) {
  const [minute] = await Promise.all([
    rateLimit({ key: `username-check:ip:${ipKey(request as any)}`, ...SEARCH }),
  ]);
  if (!minute.ok) return rateLimitedResponse(minute.retryAfterMs ?? SEARCH.windowMs);

  const { searchParams } = new URL(request.url);
  const username = (searchParams.get("username") ?? "").trim().toLowerCase();

  if (!username) {
    return NextResponse.json({ available: false, reason: "Username is required." });
  }

  if (username.length < 3 || username.length > 30) {
    return NextResponse.json({ available: false, reason: "Username must be 3–30 characters." });
  }

  if (!USERNAME_PATTERN.test(username)) {
    return NextResponse.json({
      available: false,
      reason: "Use only lowercase letters, numbers, and underscores.",
    });
  }

  if (isReservedUsername(username)) {
    return NextResponse.json({ available: false, reason: "That username is reserved." });
  }

  try {
    const supabase = await createClient();
    const { data, error } = await withTimeout(
      supabase.rpc("check_username_available", { p_username: username }),
      3_000,
      "check_username_available",
    );

    if (error) {
      console.error("[username] check failed:", error.message);
      return NextResponse.json({ available: false, reason: "Unable to check username." });
    }

    return NextResponse.json({ available: !!data, username });
  } catch {
    return NextResponse.json({ available: false, reason: "Check timed out. Try again." });
  }
}
