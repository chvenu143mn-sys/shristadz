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
    // Create supabase client with request cookies for proper auth context
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.headers.get("cookie")?.split(";").map((c) => {
              const [name, value] = c.trim().split("=");
              return { name, value };
            }) ?? [];
          },
          setAll() {
            // No need to set cookies in this read-only API
          },
        },
      }
    );
    
    const { data: authUser, error: authError } = await supabase.auth.getUser();
    
    // For unauthenticated users, check if username exists without user exclusion
    // (they can claim any username that isn't taken by someone else)
    if (!authUser?.user?.id || authError) {
      const { data: existing, error: checkError } = await supabase
        .from("User")
        .select("username")
        .eq("username", username)
        .single();
      
      if (checkError) {
        // PGRST116: No row found = username is available
        if (checkError.code === "PGRST116") {
          return NextResponse.json({ available: true, username });
        }
        // Other error
        console.error("[username] check failed:", checkError.message, checkError.code);
        return NextResponse.json({ available: false, reason: `Unable to check username: ${checkError.message}` });
      }
      
      // Row found = username is taken
      return NextResponse.json({ available: false, reason: "Username already taken" });
    }
    
    const { data, error } = await supabase.rpc("check_username_available", { p_username: username });

    if (error) {
      console.error("[username] RPC check failed:", error.message, error.code);
      return NextResponse.json({ available: false, reason: "Unable to check username." });
    }

    return NextResponse.json({ available: !!data, username });
  } catch (e) {
    console.error("[username] unexpected error:", e);
    return NextResponse.json({ available: false, reason: "Check timed out. Try again." });
  }
}
