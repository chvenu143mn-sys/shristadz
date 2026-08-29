import { cookies } from "next/headers";

/**
 * Chunked-session-safe session-cookie detection.
 *
 * Supabase SSR stores auth state in cookies named `sb-<ref>-auth-token`; when the
 * JWT exceeds cookie size limits it is split into chunks named
 * `sb-<ref>-auth-token.0`, `sb-<ref>-auth-token.1`, ... The older
 * `name.endsWith("-auth-token")` check silently fails for chunked sessions and
 * misclassifies logged-in users as anonymous (which previously let personalized
 * feed responses enter the shared anonymous Redis cache).
 */
export function isSessionCookieName(name: string): boolean {
  return name.startsWith("sb-") && /-auth-token(\.\d+)?$/.test(name);
}

export async function requestHasSession(): Promise<boolean> {
  const cookieStore = await cookies();
  return cookieStore.getAll().some((c) => isSessionCookieName(c.name));
}
