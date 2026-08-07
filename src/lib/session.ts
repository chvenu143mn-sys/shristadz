import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isReservedUsername } from "@/lib/validate";

export type CurrentUser = {
  id: string;
  email: string;
  name: string | null;
  username: string;
  image: string | null;
  isVerified: boolean;
};

export type CurrentUserWithAuth = CurrentUser & {
  // react-doctor-disable-next-line supabase-client-owned-authz-field — server-only: role is read from DB
  role: string;
  // react-doctor-disable-next-line supabase-client-owned-authz-field — server-only: isAdmin is read from DB
  isAdmin: boolean;
};

export async function getCurrentUser(): Promise<CurrentUserWithAuth | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user: authUser },
      error: authErr,
    } = await supabase.auth.getUser();
    if (authErr || !authUser?.email) return null;

    const { data, error } = await supabase.rpc("get_my_auth_profile");

    // ponytail: RLS/permission errors must NOT look like logout — propagate.
    if (error) throw error;
    if (data && data.length > 0) return data[0] as CurrentUserWithAuth;

    // ponytail: profiles are created by the on_auth_user_created trigger (handle_new_user).
    // This insert fallback is best-effort only: client roles have no INSERT grant on User
    // and the table requires NOT NULL columns we don't set, so permission/constraint errors
    // are expected and must not surface as a 500.
    const base = authUser.email.split("@")[0].toLowerCase().replace(/[^a-z0-9_]/g, "") || "user";
    const start = isReservedUsername(base) ? 1 : 0;
    for (let i = start; i < 5; i++) {
      const username = i === 0 ? base : `${base}${i}`;
      if (isReservedUsername(username)) continue;
      const { error: insErr } = await supabase.from("User").insert({
        id: authUser.id,
        email: authUser.email,
        username,
        name: authUser.user_metadata?.name ?? authUser.user_metadata?.full_name ?? username,
        image: authUser.user_metadata?.avatar_url ?? null,
      });
      if (!insErr) break;
      const msg = insErr.message;
      if (msg.includes("permission denied") || msg.includes("null value") || msg.includes("username")) continue;
      throw insErr;
    }

    const { data: created } = await supabase.rpc("get_my_auth_profile");
    return (created && created.length > 0 ? created[0] : null) as CurrentUserWithAuth | null;
  } catch (err) {
    console.error("[getCurrentUser]", err);
    throw err;
  }
}

export async function requireAuth(): Promise<CurrentUserWithAuth> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Unauthorized");
  return user;
}

export async function requireAdmin(): Promise<CurrentUserWithAuth> {
  const user = await requireAuth();
  if (!user.isAdmin && user.role !== "ADMIN") throw new Error("Forbidden");
  return user;
}

export async function requireRole(...roles: string[]): Promise<CurrentUserWithAuth> {
  const user = await requireAuth();
  if (!roles.includes(user.role)) throw new Error("Forbidden");
  return user;
}
