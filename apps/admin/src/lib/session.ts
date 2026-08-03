import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  id: string;
  email: string;
  name: string | null;
  username: string;
  image: string | null;
  role: string;
  isAdmin: boolean;
  isVerified: boolean;
};

export async function getCurrentUser(): Promise<CurrentUser | null> {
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
    return (data as CurrentUser) ?? null;
  } catch (err) {
    console.error("[getCurrentUser]", err);
    throw err;
  }
}

export async function requireAuth(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Unauthorized");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireAuth();
  if (!user.isAdmin && user.role !== "ADMIN") throw new Error("Forbidden");
  return user;
}
