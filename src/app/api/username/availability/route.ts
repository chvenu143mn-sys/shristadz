import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse, SEARCH } from "@/lib/rate-limit";
import { withTimeout } from "@/lib/with-timeout";

const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

const RESERVED_USERNAMES = new Set([
  "admin", "administrator", "support", "help", "moderator", "mod",
  "getnayi", "shristy", "official", "team", "staff", "system",
  "root", "superuser", "api", "feed", "upload", "search", "settings",
  "profile", "discover", "trending", "login", "register",
  "signup", "signin", "logout", "about", "terms", "privacy", "contact",
  "creator", "brand", "video", "videos", "user", "users", "report",
  "notifications", "saved", "messages", "shop", "store", "cart",
]);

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

  if (RESERVED_USERNAMES.has(username)) {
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
