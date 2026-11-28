/**
 * Shared fetch helper for the Getnayi API.
 * Attaches the Supabase access token as a Bearer header when available.
 *
 * PERFORMANCE (why this is not a thin fetch wrapper):
 *
 * Every screen in this app fetches on mount, and the tab navigator keeps
 * screens alive so returning to a tab must NOT refetch. Three mechanisms make
 * repeat navigation instant instead of a fresh round trip:
 *
 *   1. TOKEN CACHE - `supabase.auth.getSession()` takes the auth lock and
 *      reads the (in-memory) session store on every call. Awaiting it before
 *      every request added an async hop to every request. The token is cached
 *      for a minute and dropped immediately on a 401 so a refreshed session is
 *      picked up on the next call.
 *
 *   2. RESPONSE CACHE - GET responses are held for `cacheMs` (30s default).
 *      Tab switches, category re-selects and re-entering a screen reuse the
 *      cached payload. Pull-to-refresh passes `refresh: true` to bypass it.
 *
 *   3. IN-FLIGHT DEDUPLICATION - two components asking for the same GET while
 *      the first request is still open share ONE network call. Prefetching a
 *      tab and then opening it therefore costs nothing extra.
 */
import { getSupabase } from "./supabase";

export const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? "https://www.getnayi.com";

const TOKEN_TTL_MS = 60_000;
const DEFAULT_CACHE_TTL_MS = 30_000;

let tokenCache: { token: string | null; at: number } | null = null;

async function getAccessToken(): Promise<string | null> {
  const now = Date.now();
  if (tokenCache && now - tokenCache.at < TOKEN_TTL_MS) return tokenCache.token;
  try {
    const { data } = await getSupabase().auth.getSession();
    const token = data.session?.access_token ?? null;
    tokenCache = { token, at: Date.now() };
    return token;
  } catch {
    tokenCache = { token: null, at: Date.now() };
    return null;
  }
}

/** Drop the cached token. Called when a request comes back 401. */
export function invalidateAccessToken(): void {
  tokenCache = null;
}

type CacheEntry = { at: number; value: unknown };

const responseCache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

export interface ApiFetchOptions extends RequestInit {
  skipAuth?: boolean;
  /** How long a GET response may be reused, in ms. Default 30000. 0 disables caching. */
  cacheMs?: number;
  /** Ignore the cached response and hit the network (pull-to-refresh). */
  refresh?: boolean;
}

export async function apiFetch<T>(
  path: string,
  options?: ApiFetchOptions
): Promise<T> {
  const { skipAuth, cacheMs, refresh, ...fetchOptions } = options ?? {};
  const method = (fetchOptions.method ?? "GET").toUpperCase();
  const cacheable = method === "GET";
  const ttl = cacheMs ?? DEFAULT_CACHE_TTL_MS;
  const key = `${method}:${path}`;

  if (cacheable && ttl > 0 && !refresh) {
    const hit = responseCache.get(key);
    if (hit && Date.now() - hit.at < ttl) return hit.value as T;
    const pending = inflight.get(key);
    if (pending) return pending as Promise<T>;
  }

  const run = (async () => {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(fetchOptions.headers as Record<string, string>),
    };

    if (!skipAuth) {
      const token = await getAccessToken();
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
    }

    const url = path.startsWith("http") ? path : `${API_BASE}${path}`;
    const res = await fetch(url, { ...fetchOptions, headers });

    if (res.status === 401) invalidateAccessToken();

    if (!res.ok) {
      // Surface the endpoint's own message when it sends one ("Sign in to save
      // your interests." reads far better in a form than "API error 401").
      let detail = "";
      try {
        const payload = (await res.json()) as { error?: unknown };
        if (typeof payload?.error === "string") detail = payload.error;
      } catch {
        // error body was not JSON
      }
      throw new Error(detail || `API error ${res.status}: ${res.statusText}`);
    }

    if (res.status === 204) return undefined as T;

    const value = (await res.json()) as T;
    if (cacheable && ttl > 0) {
      responseCache.set(key, { at: Date.now(), value });
    }
    return value;
  })();

  if (cacheable && ttl > 0) {
    inflight.set(key, run);
    run.catch(() => {
      // A failed request must not be cached, and must not poison the in-flight
      // slot for the next caller.
    }).finally(() => {
      if (inflight.get(key) === run) inflight.delete(key);
    });
  }

  return run;
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  return apiFetch<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function apiDelete(path: string): Promise<void> {
  await apiFetch<unknown>(path, { method: "DELETE" });
}

/**
 * Warm a GET endpoint without waiting for it. Used to pre-load the tabs a
 * user is likely to open next, so the first tap renders from cache.
 */
export function prefetch(path: string, cacheMs = DEFAULT_CACHE_TTL_MS): void {
  void apiFetch(path, { cacheMs }).catch(() => {});
}

/** Drop every cached response. Used on sign-out / account switch. */
export function clearApiCache(): void {
  responseCache.clear();
  inflight.clear();
  tokenCache = null;
}
