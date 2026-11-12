import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { isSessionCookieName } from "@/lib/cookies";

const STATUS_CACHE_TTL_MS = 30_000;
const STATUS_CACHE_MAX_ENTRIES = 200;

// Invalidation model:
//  - Same-instance: invalidated on accept (/api/legal/accept) and on consent
//    grant/withdraw (/api/legal/consent), keyed per user (session cookie hash).
//  - Cross-instance: this is an in-memory per-instance cache. There is no
//    distributed cache (Redis etc.) in the architecture, and introducing one
//    for this purpose is out of scope. The 30s TTL bounds the residual
//    staleness window on other warm instances; the UI re-fetches status after
//    any local mutation, so the user-visible surface is always fresh on the
//    instance that performed the action.

type CacheEntry = { expires: number; body: string };

// Route handlers can land in separate bundles, so the cache is parked on
// globalThis: an accept in one route must invalidate the status read in another.
const globalStore = globalThis as typeof globalThis & {
  __getnayiLegalStatusCache?: Map<string, CacheEntry>;
};
const statusCache: Map<string, CacheEntry> =
  globalStore.__getnayiLegalStatusCache ??
  (globalStore.__getnayiLegalStatusCache = new Map<string, CacheEntry>());

export function hasSessionCookie(request: NextRequest): boolean {
  return Array.from(request.cookies.getAll()).some((c) => isSessionCookieName(c.name));
}

export function statusCacheKey(request: NextRequest): string {
  const parts = request.cookies
    .getAll()
    .filter((c) => isSessionCookieName(c.name))
    .map((c) => `${c.name}=${c.value}`)
    .sort();
  return createHash("sha256").update(parts.join("&")).digest("hex");
}

export function readStatusCache(key: string): string | null {
  const hit = statusCache.get(key);
  if (!hit) return null;
  if (hit.expires <= Date.now()) {
    statusCache.delete(key);
    return null;
  }
  return hit.body;
}

export function writeStatusCache(key: string, body: string): void {
  statusCache.delete(key);
  statusCache.set(key, { expires: Date.now() + STATUS_CACHE_TTL_MS, body });
  if (statusCache.size <= STATUS_CACHE_MAX_ENTRIES) return;
  const now = Date.now();
  for (const [entryKey, entry] of statusCache) {
    if (entry.expires <= now) statusCache.delete(entryKey);
  }
  while (statusCache.size > STATUS_CACHE_MAX_ENTRIES) {
    const oldest = statusCache.keys().next();
    if (oldest.done) break;
    statusCache.delete(oldest.value);
  }
}

export function invalidateStatusCache(request: NextRequest): void {
  if (!hasSessionCookie(request)) return;
  statusCache.delete(statusCacheKey(request));
}
