import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

function usernameFromEmail(email: string) {
  const base = email.split("@")[0].toLowerCase().replace(/[^a-z0-9_]/g, "");
  return base || `user${Math.floor(Math.random() * 100000)}`;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const type = searchParams.get("type");
  let next = searchParams.get("next") ?? "/feed";

  // Debug: log what Supabase actually sends
  console.log("[auth-callback]", { type, next, hasCode: !!code, url: request.url });

  try {
    if (code) {
      const supabase = await createClient();
      // Recovery/link flows arrive with session already set by Supabase verify.
      // OAuth flows need explicit code exchange.
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const { error: exchangeErr } = session ? { error: null } : await supabase.auth.exchangeCodeForSession(code);
      if (!exchangeErr) {
      // Recovery flow: always land on password reset page, never the feed
      if (type === "recovery" || next.startsWith("/reset-password")) {
        next = "/reset-password";
        console.log("[auth-callback] recovery detected, redirecting to /reset-password");
      }
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.email) {
        try {
          const existing = await prisma.user.findUnique({ where: { id: user.id } });
          if (!existing) {
            let username = usernameFromEmail(user.email);
            let attempt = 0;
            while (await prisma.user.findUnique({ where: { username } })) {
              attempt += 1;
              username = `${usernameFromEmail(user.email)}${attempt}`;
            }
            await prisma.user.create({
              data: {
                id: user.id,
                email: user.email,
                username,
                name: user.user_metadata?.name ?? user.user_metadata?.full_name ?? username,
                image: user.user_metadata?.avatar_url ?? null,
                role: "USER",
              },
            });
          }
        } catch (dbErr) {
          // Log and continue — user exists in Supabase Auth, just skip the Prisma shadow
          console.error("[auth-callback] prisma upsert failed:", dbErr);
        }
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
