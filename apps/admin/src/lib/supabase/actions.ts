"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clearGateTicket } from "@/lib/session";
import { adminLoginRateLimit } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";

export type AdminAuthResult = { error?: string };

export async function signInAsAdmin(
  _prev: AdminAuthResult,
  formData: FormData
): Promise<AdminAuthResult> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const blockedForMs = await adminLoginRateLimit(email);
  if (blockedForMs !== undefined) {
    await logSecurityEvent("rate_limit_blocked", "admin", email, {
      reason: "admin_login",
      retryAfterMs: blockedForMs,
    });
    return { error: "Too many sign-in attempts. Try again later." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    await logSecurityEvent("admin_login_failed", "admin", email, { reason: "invalid_password" });
    return { error: "Invalid email or password." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.id) {
    await supabase.auth.signOut();
    await logSecurityEvent("admin_login_failed", "admin", email, { reason: "session_error" });
    return { error: "Session error. Please sign in again." };
  }

  const adminClient = createAdminClient();
  const { data: profile, error: profileErr } = await adminClient
    .from("User")
    .select("isAdmin, role")
    .eq("id", user.id)
    .maybeSingle();
  if (profileErr || !profile || (!profile.isAdmin && profile.role !== "ADMIN")) {
    await supabase.auth.signOut();
    await logSecurityEvent("admin_login_failed", "admin", email, { reason: "not_admin", id: user.id });
    return { error: "This account does not have admin access." };
  }

  await logSecurityEvent("admin_login", "admin", email, { id: user.id });

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signOutAdmin() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  // Revoke the secret-link door pass - a signed-out browser must re-unlock
  // via /gate before it can reach /login again (middleware 404s without a
  // valid ticket, so /login is not a valid sign-out landing page).
  await clearGateTicket();
  revalidatePath("/", "layout");
  redirect(process.env.NEXT_PUBLIC_MAIN_SITE_URL ?? "/login");
}
