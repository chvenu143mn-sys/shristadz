import "server-only";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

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
    const { data, error } = await supabase
      .from("User")
      .select("id, email, username, name, image, role, isAdmin, isVerified")
      .eq("id", authUser.id)
      .maybeSingle();
    if (error) throw error;
    return (data as CurrentUserWithAuth) ?? null;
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