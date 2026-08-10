import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const type = searchParams.get("type");
  const rawNext = searchParams.get("next") ?? "/dashboard";
  let next = "/dashboard";
  try {
    const nextUrl = new URL(rawNext, origin);
    if (nextUrl.origin === origin && nextUrl.pathname.startsWith("/")) {
      next = nextUrl.pathname;
    }
  } catch {
    // keep default /dashboard
  }

  console.log("[auth-callback]", { type, next, hasCode: !!code, url: request.url });

  try {
    if (code) {
      const supabase = await createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const { error: exchangeErr } = session ? { error: null } : await supabase.auth.exchangeCodeForSession(code);
      if (!exchangeErr) {
        if (type === "recovery" || next.startsWith("/reset-password")) {
          next = "/reset-password";
        }
        return NextResponse.redirect(`${origin}${next}`);
      }
    }
  } catch (err) {
    console.error("[auth-callback] crash:", err);
    return NextResponse.redirect(`${origin}/login?error=callback_error`);
  }

  return NextResponse.redirect(`${origin}/login?error=oauth`);
}
