/**
 * Session presence for the client nav gate. The real sb-* session cookie is
 * HttpOnly (invisible to document.cookie after a password login  -  verified
 * live 2026-10-05), so the middleware stamps this non-HttpOnly marker on
 * every response: set while a session cookie is present, cleared when it
 * disappears. Clients read ONLY presence  -  never a token.
 */
export const SESSION_MARKER_COOKIE = "gn_authed";

export function hasSessionCookie(): boolean {
  if (typeof document === "undefined") return false;
  if (typeof document.cookie !== "string") return false;
  return document.cookie
    .split(";")
    .some((c) => {
      const name = c.trim().split("=")[0];
      if (name === undefined) return false;
      if (name === SESSION_MARKER_COOKIE) return true;
      return name.startsWith("sb-") && /-auth-token(\.\d+)?$/.test(name);
    });
}

let cachedRole: string | null = null;
let cachedSession: boolean | null = null;
let inflight: Promise<string | null> | null = null;

export function invalidateFlowRole(): void {
  cachedRole = null;
  cachedSession = null;
  inflight = null;
}

async function fetchRole(): Promise<string | null> {
  const res = await fetch("/api/flow/state?path=%2Ffeed", {
    cache: "no-store",
    credentials: "same-origin",
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) throw new Error(`flow state responded ${res.status}`);
  const data = (await res.json()) as { role?: string | null };
  return typeof data.role === "string" ? data.role : null;
}

export async function syncRoleForPath(): Promise<string | null> {
  const session = hasSessionCookie();
  if (!session) {
    invalidateFlowRole();
    return null;
  }
  if (cachedSession === true) return cachedRole;
  if (inflight) return inflight;
  inflight = fetchRole()
    .then((role) => {
      cachedSession = true;
      cachedRole = role;
      return role;
    })
    .catch(() => {
      inflight = null;
      return null;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
