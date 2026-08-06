import "server-only";
import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

// Secret-link gate cookie (value is an HMAC ticket, never the raw key).
export const GATE_COOKIE = "gn_admin_gate";

export async function clearGateTicket(): Promise<void> {
  (await cookies()).delete(GATE_COOKIE);
}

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
    const { data: { user: authUser }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !authUser?.email) return null;
    const { data, error } = await supabase.rpc("get_my_auth_profile");
    if (error) throw error;
    if (data && data.length > 0) return data[0] as CurrentUserWithAuth;
    return null;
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

export async function requireAdminOrResponse(): Promise<
  { user: CurrentUserWithAuth } | { error: Response }
> {
  try {
    const user = await requireAdmin();
    return { user };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "Unauthorized") {
      return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
    }
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
}