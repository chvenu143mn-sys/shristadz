"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Route guard for admin panel - verifies the current session user has admin
 * access in the database. Must be called at the start of a server component.
 *
 * Auth is checked via the user-session client (read from cookies); the
 * isAdmin/role check reads the database (single source of truth, never
 * user-editable metadata) via the service-role client.
 *
 * API-route equivalent: `lib/session.ts` -> `requireAdminOrResponse`. Both
 * resolve role via the same DB-backed path; if you change the authorization
 * model, update both.
 */
export async function requireAdmin(): Promise<{ id: string; email?: string }> {
  const session = await createClient();
  const {
    data: { user },
    error,
  } = await session.auth.getUser();

  if (error || !user) {
    redirect("/login?next=" + encodeURIComponent("/dashboard"));
  }

  const adminClient = createAdminClient();
  const { data: profile, error: profileError } = await adminClient
    .from("User")
    .select("isAdmin, role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile || (!profile.isAdmin && profile.role !== "ADMIN")) {
    console.error(`Admin access denied for user ${user.id}`);
    redirect("/login?next=/dashboard&error=unauthorized");
  }

  return user;
}

/**
 * Optional admin check - returns null if not admin, otherwise user.
 * Used for conditional rendering.
 */
export async function checkAdminAccess(): Promise<{ id: string; email?: string } | null> {
  try {
    return await requireAdmin();
  } catch {
    return null;
  }
}