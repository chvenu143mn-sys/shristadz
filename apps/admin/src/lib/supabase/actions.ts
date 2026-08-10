"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clearGateTicket } from "@/lib/session";

export type AdminAuthResult = { error?: string };

export async function signInAsAdmin(
  _prev: AdminAuthResult,
  formData: FormData
): Promise<AdminAuthResult> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Invalid email or password." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.id) {
    await supabase.auth.signOut();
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
    return { error: "This account does not have admin access." };
  }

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
