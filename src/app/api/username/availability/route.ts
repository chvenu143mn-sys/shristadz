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
    
    const { data: authUser, error: authError } = await supabase.auth.getUser();
    
    // For unauthenticated users, check if username exists directly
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
        console.error("[username] unauthenticated check failed:", checkError.message, checkError.code);
        return NextResponse.json({ available: false, reason: `Unable to check username: ${checkError.message}` });
      }
      
      // Row found = username is taken
      return NextResponse.json({ available: false, reason: "Username already taken" });
    }
    
    // For authenticated users, check if username is taken by another user
    // Exclude the current user's existing username from the check
    const userId = authUser.user.id;
    
    // First, check if this user already has this username
    const { data: ownProfile } = await supabase
      .from("User")
      .select("username")
      .eq("id", userId)
      .single();
    
    // If user already has this username, it's available to them
    if (ownProfile?.username?.toLowerCase() === username) {
      return NextResponse.json({ available: true, username });
    }
    
    // Check if another user has taken this username
    const { data: existing, error: checkError } = await supabase
      .from("User")
      .select("username")
      .eq("username", username)
      .neq("id", userId)
      .single();
    
    if (checkError) {
      // PGRST116: No row found = username is available
      if (checkError.code === "PGRST116") {
        return NextResponse.json({ available: true, username });
      }
      console.error("[username] authenticated check failed:", checkError.message, checkError.code);
      return NextResponse.json({ available: false, reason: "Unable to check username." });
    }
    
    // Row found = username is taken by someone else
    return NextResponse.json({ available: false, reason: "Username already taken" });
  } catch (e) {
    console.error("[username] unexpected error:", e);
    return NextResponse.json({ available: false, reason: "Check timed out. Try again." });
  }
}
