"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rateLimit";

function usernameFromEmail(email: string) {
  const base = email.split("@")[0].toLowerCase().replace(/[^a-z0-9_]/g, "");
  return base || `user${Math.floor(Math.random() * 100000)}`;
}

async function ensureUserRecord(userId: string, email: string, name?: string | null) {
  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (existing) return existing;
  let username = usernameFromEmail(email);
  let attempt = 0;
  while (await prisma.user.findUnique({ where: { username } })) {
    attempt += 1;
    username = `${usernameFromEmail(email)}${attempt}`;
  }
  return prisma.user.create({
    data: { id: userId, email, username, name: name ?? username, role: "USER" },
  });
}

export type AuthResult = { error?: string };

export async function signInWithPassword(
  _prev: AuthResult,
  formData: FormData
): Promise<AuthResult> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) return { error: "Invalid email or password." };
  if (data.user) {
    await ensureUserRecord(data.user.id, data.user.email ?? email, data.user.user_metadata?.name);
  }

  revalidatePath("/", "layout");
  redirect("/feed");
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

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { name } },
  });

  if (error) {
    if (error.message.toLowerCase().includes("already")) {
      return { error: "That email is already registered. Try signing in." };
    }
    return { error: error.message };
  }

  if (data.user) {
    await ensureUserRecord(data.user.id, data.user.email ?? email, name);
  }

  if (data.session) {
    revalidatePath("/", "layout");
    redirect("/feed");
  }

  return { error: "Check your email to confirm your account, then sign in." };
}

export async function resetPassword(_prev: AuthResult, formData: FormData): Promise<AuthResult> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) return { error: "Enter your email address." };

  const hdrs = await headers();
  const ip = hdrs.get("x-forwarded-for")?.split(",")[0].trim() ?? hdrs.get("x-real-ip") ?? "unknown";
  const rateIp = rateLimit(`reset:ip:${ip}`);
  if (!rateIp.ok) return { error: `Too many requests. Try again in ${Math.ceil(rateIp.retryAfterSec / 60)}m.` };
  const rateEmail = rateLimit(`reset:email:${email}`);
  if (!rateEmail.ok) return {};

  const supabase = await createClient();
  // Always return success: never reveal whether the email exists (enumeration)
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/auth/callback?next=/reset-password`,
  }).catch(() => null);

  return {};
}

export async function updatePassword(_prev: AuthResult, formData: FormData): Promise<AuthResult> {
  const password = String(formData.get("password") ?? "");
  if (password.length < 12) return { error: "Password must be at least 12 characters." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  return {};
}

export async function signInWithGoogle() {
  const supabase = await createClient();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback` },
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
