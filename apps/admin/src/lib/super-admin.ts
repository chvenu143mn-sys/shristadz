import { createAdminClient } from "@/lib/supabase/admin";

/**
 * SEC-025: admin_role is the column the platform always meant to carry
 * finer-grained panel authority (202608150001_legal_schema.sql). Acting on
 * another ADMIN requires SUPER_ADMIN; every action against an ordinary
 * account is unchanged.
 *
 * Fail closed: if the target's or the caller's row cannot be read, the action
 * is denied. An unreadable target is never assumed to be an ordinary user.
 */
export async function mayActOn(
  admin: ReturnType<typeof createAdminClient>,
  callerId: string,
  targetId: string
): Promise<boolean> {
  const { data: caller, error: callerErr } = await admin
    .from("User")
    .select("admin_role")
    .eq("id", callerId)
    .maybeSingle();
  if (callerErr || !caller) return false;

  const { data: target, error: targetErr } = await admin
    .from("User")
    .select("isAdmin, role")
    .eq("id", targetId)
    .maybeSingle();
  if (targetErr || !target) return false;

  const targetIsAdmin = target.isAdmin === true || target.role === "ADMIN";
  if (!targetIsAdmin) return true;
  return caller.admin_role === "SUPER_ADMIN";
}

export const PEER_ADMIN_DENIED = "Only a super admin can act on another admin's account";
