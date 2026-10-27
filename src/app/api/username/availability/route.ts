import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse, SEARCH } from "@/lib/rate-limit";
import { withTimeout } from "@/lib/with-timeout";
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
    const supabase = await createClient();
    const { data: user, error: userError } = await supabase.auth.getUser();
    
    // For unauthenticated users, check if username exists without user exclusion
    // (they can claim any username that isn't taken by someone else)
    if (!user?.user?.id) {
      const { data: existing, error: checkError } = await withTimeout(
        supabase
          .from("User")
          .select("username")
          .eq("username", username.toLowerCase())
          .single(),
        3_000,
        "username check",
      );
      
      if (checkError && checkError.code === "PGRST116") {
        return NextResponse.json({ available: true, username });
      }
      if (checkError) {
        console.error("[username] check failed:", checkError.message);
        return NextResponse.json({ available: false, reason: "Unable to check username." });
      }
      return NextResponse.json({ available: false, reason: "Username already taken" });
    }
    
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
