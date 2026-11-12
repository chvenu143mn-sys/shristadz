/**
 * Shared fetch helper for admin panel pages (replaces the old useAdminList /
 * useAdminAction hooks). GETs default to `cache: "no-store"` so panel data is
 * never served from a stale cache. Non-2xx responses throw an Error carrying
 * the HTTP status and the parsed JSON body (for the caller's own error
 * branches).
 */
export async function adminGet<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { cache: "no-store", ...init });
  if (!res.ok) {
    let body: Record<string, unknown> = {};
    try {
      body = await res.json();
    } catch {
      // non-JSON error body (proxy HTML, etc.) — the status carries the signal
    }
    const err = new Error(
      typeof body?.error === "string" && body.error ? body.error : `Request failed (${res.status})`
    ) as Error & { status?: number; body?: Record<string, unknown> };
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return (await res.json()) as T;
}
