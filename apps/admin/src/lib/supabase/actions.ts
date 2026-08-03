"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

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
  if (user?.id) {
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
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signOutAdmin() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
