"use server";

import { redirect } from "next/navigation";
import type { CurrentUserWithAuth } from "@/lib/session";
import { getCurrentUser } from "@/lib/session";

/**
 * Route guard for protected user routes (upload, settings, saved, profile).
 * Must be called at the start of a server component (e.g. a layout).
 * Redirects to /login when there is no authenticated user.
 */
export async function requireAuth(): Promise<CurrentUserWithAuth> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}