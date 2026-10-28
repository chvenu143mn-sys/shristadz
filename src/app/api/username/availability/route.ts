import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { ipKey, rateLimit, rateLimitedResponse, SEARCH } from "@/lib/rate-limit";
import { isReservedUsername, USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH, USERNAME_PATTERN } from "@/lib/validate";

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

  if (username.length < USERNAME_MIN_LENGTH || username.length > USERNAME_MAX_LENGTH) {
    return NextResponse.json({
      available: false,
      reason: `Username must be ${USERNAME_MIN_LENGTH}–${USERNAME_MAX_LENGTH} characters.`,
    });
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
    // Cookie-attached client so the JWT rides along: check_username_available
    // is SECURITY DEFINER (RLS would hide other users' rows from a plain
    // "User" scan, making every taken name look available) and excludes the
    // caller's own handle via auth.uid().
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            const cookieHeader = request.headers.get("cookie");
            if (!cookieHeader) return [];
            return cookieHeader.split(";").map((c) => {
              const [name, ...valueParts] = c.trim().split("=");
              const value = valueParts.join("=");
              return { name, value };
            });
          },
          setAll() {
            // No need to set cookies in this read-only API
          },
        },
      }
    );

    const { data: available, error: rpcError } = await supabase.rpc(
      "check_username_available",
      { p_username: username }
    );

    if (rpcError) {
      console.error("[username] availability rpc failed:", rpcError.message, rpcError.code);
      return NextResponse.json({ available: false, reason: "Unable to check username." });
    }

    if (available === false) {
      return NextResponse.json({ available: false, reason: "Username already taken" });
    }

    return NextResponse.json({ available: true, username });
  } catch (e) {
    console.error("[username] unexpected error:", e);
    return NextResponse.json({ available: false, reason: "Check timed out. Try again." });
  }
}