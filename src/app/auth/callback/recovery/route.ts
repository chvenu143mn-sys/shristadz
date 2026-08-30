import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Dedicated recovery callback. The reset email redirects here because Supabase
// drops custom query params (like ?next=/reset-password) on the recovery
// redirect — path segments survive, query strings don't. Anyone landing here
// with a valid code ALWAYS ends up on /reset-password, never the feed.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  try {
    if (code) {
      const supabase = await createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          console.error("[auth-callback/recovery] code exchange failed:", error.message);
          return NextResponse.redirect(`${origin}/forgot-password?error=expired`);
        }
      }
      return NextResponse.redirect(`${origin}/reset-password`);
    }
  } catch (err) {
    console.error("[auth-callback/recovery] crash:", err);
    return NextResponse.redirect(`${origin}/forgot-password?error=callback_error`);
  }

  return NextResponse.redirect(`${origin}/forgot-password?error=missing_code`);
}
