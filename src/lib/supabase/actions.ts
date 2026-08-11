"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  LOGIN,
  LOGIN_DAY,
  LOGIN_HOUR,
  RESET,
  SIGNUP,
  SIGNUP_DAY,
  ipKeyFromHeaders,
  rateLimit,
} from "@/lib/rate-limit";

export type AuthResult = { error?: string; success?: boolean; requiresEmailConfirmation?: boolean };

function getSiteUrl(): string {
  const url = process.env.NEXT_PUBLIC_SITE_URL;
  if (!url) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("NEXT_PUBLIC_SITE_URL must be set in production");
    }
    return "http://localhost:3000";
  }
  return url;
}

async function isRateLimited(prefix: string, buckets: readonly { limit: number; windowMs: number }[]): Promise<boolean> {
  const hdrs = await headers();
  const ip = ipKeyFromHeaders(hdrs);
  const results = await Promise.all(
    buckets.map((b) => rateLimit({ key: `${prefix}:${ip}`, ...b }))
  );
  return results.some((r) => !r.ok);
}

export async function signInWithPassword(
  _prev: AuthResult,
  formData: FormData
): Promise<AuthResult> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) return { error: "Enter your email and password." };

  if (await isRateLimited("login", [LOGIN, LOGIN_HOUR, LOGIN_DAY])) {
    return { error: "Too many sign-in attempts. Try again later." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) return { error: "Invalid email or password." };

  revalidatePath("/", "layout");
  return { success: true };
}

export async function signUpWithPassword(
  _prev: AuthResult,
  formData: FormData
): Promise<AuthResult> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!name || !email || !password) return { error: "Fill in all fields." };
  if (password.length < 8) return { error: "Use at least 8 characters." };

  if (await isRateLimited("signup", [SIGNUP, SIGNUP_DAY])) {
    return { error: "Too many accounts created from this network. Try again later." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { name } },
  });

  if (error) {
    console.error("[signUp] error:", error);
    if (error.message.toLowerCase().includes("already")) {
      return {
        requiresEmailConfirmation: true,
        error: "If an account exists for this email, check your inbox.",
      };
    }
    return { error: "We couldn't create your account. Please try again." };
  }

  if (data.session) {
    revalidatePath("/", "layout");
    return { success: true }; // client will redirect to /feed
  }

  // Supabase requires email confirmation — tell the client
  return { requiresEmailConfirmation: true, error: "Check your email to confirm your account, then sign in." };
}

export async function resetPassword(_prev: AuthResult, formData: FormData): Promise<AuthResult> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) return { error: "Enter your email address." };

  if (await isRateLimited("reset", [RESET])) {
    return { error: "Too many reset requests. Try again later." };
  }

  const supabase = await createClient();
  // Always return success: never reveal whether the email exists (enumeration)
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${getSiteUrl()}/auth/callback?next=/reset-password`,
  }).catch(() => null);

  return {};
}

export async function updatePassword(_prev: AuthResult, formData: FormData): Promise<AuthResult> {
  const password = String(formData.get("password") ?? "");
  if (password.length < 12) return { error: "Password must be at least 12 characters." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    console.error("[updatePassword] error:", error);
    return { error: "We couldn't update your password. Please try again." };
  }
  return {};
}

export async function signInWithGoogle(redirectPath?: string) {
  const supabase = await createClient();
  const origin = getSiteUrl();
  const safeRedirect =
    redirectPath && redirectPath.startsWith("/") && !redirectPath.startsWith("//")
      ? redirectPath
      : "/feed";
  const redirectTo = `${origin}/auth/callback?next=${encodeURIComponent(safeRedirect)}`;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo },
  });

  if (error || !data.url) {
    redirect("/login?error=google");
  }
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
