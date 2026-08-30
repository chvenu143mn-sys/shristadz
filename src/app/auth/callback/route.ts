import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const type = searchParams.get("type");
  const rawNext = searchParams.get("next") ?? "/feed";
  const isSafePath =
    rawNext.startsWith("/") &&
    !rawNext.startsWith("//") &&
    !rawNext.includes("\\") &&
    !rawNext.includes("@");
  // Preserve query string (e.g. /feed?tab=following) so intent survives the OAuth round-trip
  const next = isSafePath ? new URL(rawNext, origin).pathname + new URL(rawNext, origin).search : "/feed";

  console.log("[auth-callback]", { type, next, hasCode: !!code });

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=oauth`);
  }

  let response = NextResponse.redirect(
    type === "recovery" || next.startsWith("/reset-password")
      ? `${origin}/reset-password`
      : `${origin}${next}`
  );

  // Cookies are coupled to the redirect response directly (the official
  // @supabase/ssr route-handler pattern) so the fresh session survives the
  // redirect instead of being dropped with the request's cookie store.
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
          response = NextResponse.redirect(response.headers.get("location") ?? `${origin}${next}`);
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  try {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("[auth-callback] code exchange failed:", error.message);
      return NextResponse.redirect(`${origin}/login?error=callback_error`);
    }
  } catch (err) {
    console.error("[auth-callback] crash:", err);
    return NextResponse.redirect(`${origin}/login?error=callback_error`);
  }

  return response;
}
