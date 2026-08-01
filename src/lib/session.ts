import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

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
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user?.email) return null;

    const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
    if (!dbUser) return null;

    return {
      id: dbUser.id,
      email: dbUser.email,
      name: dbUser.name,
      username: dbUser.username,
      image: dbUser.image,
      role: dbUser.role,
      isAdmin: dbUser.isAdmin,
      isVerified: dbUser.isVerified,
    };
  } catch (err) {
    console.error("[getCurrentUser]", err);
    return null;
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

export async function requireRole(...roles: string[]): Promise<CurrentUser> {
  const user = await requireAuth();
  if (!roles.includes(user.role)) throw new Error("Forbidden");
  return user;
}
