"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { CurrentUserWithAuth } from "@/lib/session";
import { getCurrentUser } from "@/lib/session";

/**
 * Route guard for protected user routes (upload, settings, saved, profile).
 * Must be called at the start of a server component (e.g. a layout).
 * Redirects to /login (with return path) when there is no authenticated user.
 */
export async function requireAuthOrRedirect(): Promise<CurrentUserWithAuth> {
  const user = await getCurrentUser();
  if (!user) {
    const pathname = (await headers()).get("x-pathname") ?? null;
    const safe =
      pathname && pathname.startsWith("/") && !pathname.startsWith("//")
        ? pathname
        : null;
    redirect(safe ? `/login?redirect=${encodeURIComponent(safe)}` : "/login");
  }
  return user;
}