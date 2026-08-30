import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Dedicated recovery callback. The reset email redirects here because Supabase
// drops custom query params on the recovery redirect — path segments always
// survive, so anyone landing here with a valid code ALWAYS ends up on
// /reset-password, never the feed.
//
// Cookies are coupled to the redirect response directly (the official
// @supabase/ssr route-handler pattern): setting them via the next/headers
// cookie store and returning NextResponse.redirect() can drop the session
// cookies, which used to leave the user "signed out" on the reset form.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(`${origin}/forgot-password?error=missing_code`);
  }

  let response = NextResponse.redirect(`${origin}/reset-password`);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.redirect(`${origin}/reset-password`);
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("[auth-callback/recovery] code exchange failed:", error.message);
    return NextResponse.redirect(`${origin}/forgot-password?error=expired`);
  }

  return response;
}
