export function hasSessionCookie(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie
    .split(";")
    .some((c) => {
      const name = c.trim().split("=")[0];
      return name !== undefined && name.startsWith("sb-") && /-auth-token(\.\d+)?$/.test(name);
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
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { role?: string | null };
  return typeof data.role === "string" ? data.role : null;
}

export async function syncRoleForPath(): Promise<string | null> {
  const session = hasSessionCookie();
  if (!session) {
    invalidateFlowRole();
    return null;
  }
  if (cachedSession === true && cachedRole !== null) return cachedRole;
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
