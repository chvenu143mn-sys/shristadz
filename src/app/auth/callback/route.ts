import { NextResponse, type NextRequest } from "next/server";
import type { ResponseCookie } from "next/dist/compiled/@edge-runtime/cookies";
import { revalidatePath } from "next/cache";
import { createServerClient } from "@supabase/ssr";
import { isSafeRedirectPath } from "@/lib/redirect";
import {
  MFA_COOKIE_BASE,
  MFA_PENDING_COOKIE,
  MFA_PENDING_TTL_SECONDS,
  MFA_VERIFIED_COOKIE,
  MFA_VERIFIED_TTL_SECONDS,
  mintTicket,
  verifyTicket,
} from "@/lib/mfa-ticket";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const type = searchParams.get("type");
  const rawNext = searchParams.get("next") ?? "/feed";
  const next = isSafeRedirectPath(rawNext) ? new URL(rawNext, origin).pathname + new URL(rawNext, origin).search : "/feed";
  const isMfaChallenge = next.startsWith("/login/mfa");

  console.log("[auth-callback]", { type, next, hasCode: !!code });

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=oauth`);
  }

  // For signup confirmation, redirect to verified page so the user
  // can see their success and proceed. The session from the verification
  // link exchange is preserved by the cookie-setting client below.
  const initialPath = type === "signup" ? "/auth/verified" : "";

  let response = NextResponse.redirect(
    type === "recovery" || next.startsWith("/reset-password")
      ? `${origin}/reset-password`
      : initialPath
        ? `${origin}${initialPath}`
        : `${origin}${next}`
  );

  // The Supabase client calls setAll whenever it wants to write auth cookies
  // (flow-state cleanup, session persistence, deletions). Several branches
  // below REASSIGN `response` to a fresh redirect, and a fresh object's cookie
  // jar starts empty — so any cookie attached to the previous object would be
  // silently dropped (the session never reaching the browser). Keep every
  // cookie in a list and re-apply it to whatever redirect we finally send.
  const pendingCookies: Array<{ name: string; value: string; options?: Partial<ResponseCookie> }> = [];
  const applyPendingCookies = (target: NextResponse) => {
    for (const c of pendingCookies) target.cookies.set(c.name, c.value, c.options);
  };
  const redirectTo = (location: string): NextResponse => {
    const target = NextResponse.redirect(location);
    applyPendingCookies(target);
    return target;
  };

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
          for (const { name, value, options } of cookiesToSet) {
            pendingCookies.push({ name, value, options });
            response.cookies.set(name, value, options);
          }
        },
      },
    }
  );

  try {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      // The OAuth redirect can be delivered twice (browser retry / duplicate
      // navigation). The first exchange already consumed the PKCE flow state
      // and established the session, so a second exchange on the same code
      // legitimately fails with "invalid flow state" — bouncing to login
      // would strand a perfectly good session and ask the user to sign in
      // again. When a session already exists, resume the normal post-auth
      // flow instead of failing.
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        console.error("[auth-callback] code exchange failed:", error.message);
        return NextResponse.redirect(`${origin}/login?error=callback_error`);
      }
      console.warn("[auth-callback] duplicate callback; session resumed:", error.message);
    } else {
      console.log("[auth-callback] exchange ok; response cookies", {
        names: response.cookies.getAll().map((c) => c.name),
        location: response.headers.get("location"),
      });
    }
  } catch (err) {
    console.error("[auth-callback] crash:", err);
    return NextResponse.redirect(`${origin}/login?error=callback_error`);
  }

  // NEW Google users (profileSetupRequired=true) must choose their own
  // Getnayi name + username before entering the app. Existing users skip.
  if (type !== "signup" && type !== "recovery" && !next.startsWith("/reset-password") && !isMfaChallenge) {
    try {
      const { data: needsSetup } = await supabase.rpc("needs_profile_setup");
      if (needsSetup === true) {
        response = redirectTo(`${origin}/auth/profile-setup`);
      }
    } catch {
      // If the flag can't be read, proceed on the normal path (fail open to
      // the existing experience; the profile-setup gate also runs client-side).
    }
  }

  // For signup confirmation or OAuth sign-in: after the session is established,
  // mark onboarding complete. Username comes from auth metadata (set during
  // signUp) — for OAuth it will be null and the user can set it later in Settings.
  // Either way, the user goes straight to /feed.
  // Skip for recovery (type=recovery) and MFA challenges — those don't establish
  // a fresh onboarding state.
  if (type === "signup" || (!isMfaChallenge && type !== "recovery" && type !== "invite")) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const rawUsername = typeof user?.user_metadata?.username === "string" ? user.user_metadata.username : null;
    const username = rawUsername ? rawUsername.trim().toLowerCase() : null;
    // Pass auth metadata via p_auth_meta so the RPC can INSERT the User row
    // if the handle_new_user trigger hasn't run yet (Google OAuth edge case).
    // p_profile is left null — it's for beauty profile data, not metadata.
    const authMeta = {
      email: user?.email ?? null,
      name: user?.user_metadata?.name ?? user?.user_metadata?.full_name ?? null,
      avatar_url: user?.user_metadata?.avatar_url ?? null,
    };
    const { error: onboardingError } = await supabase.rpc("complete_my_onboarding", {
      p_username: username ?? null,
      p_auth_meta: authMeta,
    });
    if (onboardingError) {
      console.error("[auth-callback] complete_my_onboarding failed:", onboardingError.message);
    }
    // Persist the signup birth date (auth metadata -> User.birthDate) for the
    // confirmed-email path, which has no session at signUp time.
    try {
      await supabase.rpc("sync_my_signup_birth_date");
    } catch (syncError) {
      console.error("[auth-callback] sync_my_signup_birth_date failed:", syncError);
    }
    void revalidatePath("/", "layout");
  }

  // Email second-factor via magic link: the link itself proves inbox control.
  // Only promote to VERIFIED when a PENDING ticket for THIS user exists, so a
  // link generated for a password-reset or OAuth flow can never satisfy the
  // gate. Without this, clicking the emailed link would loop at the challenge.
  if (isMfaChallenge) {
    const pending = await verifyTicket(request.cookies.get(MFA_PENDING_COOKIE)?.value);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (pending && user?.id === pending) {
      response.cookies.set(MFA_VERIFIED_COOKIE, await mintTicket(user.id, MFA_VERIFIED_TTL_SECONDS), {
        ...MFA_COOKIE_BASE,
        maxAge: MFA_VERIFIED_TTL_SECONDS,
      });
      response.cookies.delete(MFA_PENDING_COOKIE);
    }
    return response;
  }

  // Any other sign-in path (Google OAuth, magic link used as a first factor)
  // must still be challenged when a second factor is active. The flow guard
  // funnels them to /login/mfa, but that page needs a PENDING ticket  -  without
  // one it would terminate the session. Mint it here, where the provider has
  // just proven the first factor.
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { data: mfaData } = await supabase.rpc("get_my_mfa_state");
      const mfa = (mfaData as { totpEnabled: boolean; emailOtpEnabled: boolean }[] | null)?.[0];
      if (mfa && (mfa.totpEnabled || mfa.emailOtpEnabled)) {
        response.cookies.set(MFA_PENDING_COOKIE, await mintTicket(user.id, MFA_PENDING_TTL_SECONDS), {
          ...MFA_COOKIE_BASE,
          maxAge: MFA_PENDING_TTL_SECONDS,
        });
      }
    }
  } catch (err) {
    // Never block a completed OAuth exchange on the second-factor hand-off; the
    // flow guard still refuses protected routes when no verified ticket exists.
    console.error("[auth-callback] mfa hand-off failed:", err instanceof Error ? err.message : String(err));
  }

  return response;
}
