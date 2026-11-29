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

/**
 * Mutating counterpart to `adminGet`. Two things here are load-bearing:
 *
 * 1. `redirect: "manual"` — an expired admin session used to answer a fetch
 *    with a 307 to /login, which `fetch` follows into a 200 HTML login page.
 *    The old call sites then read `.json()`, got nothing, caught the parse
 *    error, and returned success. The proxy now answers /api with a JSON 401,
 *    and manual redirects mean even a misconfigured hop cannot masquerade as
 *    a 2xx.
 * 2. A non-JSON 2xx body is an ERROR, not an empty success. Every admin API
 *    route answers JSON; anything else is an HTML interstitial (login page,
 *    WAF, proxy error) and the mutation did not run.
 */
export async function adminMutate<T = Record<string, unknown>>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(path, { cache: "no-store", redirect: "manual", ...init });
  if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400)) {
    throw new Error("Your admin session expired. Reload the panel and sign in again.");
  }
  let body: Record<string, unknown> = {};
  let parsed = false;
  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("json")) {
    try {
      body = await res.json();
      parsed = true;
    } catch {
      parsed = false;
    }
  }
  if (!res.ok) {
    const apiError = body?.error;
    const message =
      typeof apiError === "string" && apiError
        ? apiError
        : typeof (apiError as { message?: unknown })?.message === "string"
          ? String((apiError as { message: string }).message)
          : `Request failed (${res.status})`;
    const err = new Error(message) as Error & { status?: number; body?: Record<string, unknown> };
    err.status = res.status;
    err.body = body;
    throw err;
  }
  if (!parsed) {
    throw new Error("Unexpected response from the admin API. Reload the panel and try again.");
  }
  return body as T;
}

/**
 * Turns an `adminMutate` rejection into copy for an inline error banner.
 * Status-bearing failures already carry the API's own message; anything else
 * came from the network, so say that explicitly instead of surfacing
 * "Failed to fetch".
 */
export function mutationMessage(err: unknown, fallback: string): string {
  const status = (err as { status?: number } | null)?.status;
  const message = err instanceof Error ? err.message : "";
  if (status) return message || fallback;
  if (message && !/^failed to fetch$/i.test(message)) return `${fallback} ${message}`;
  return `${fallback} Check your connection and try again.`;
}
