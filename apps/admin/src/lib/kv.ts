/**
 * Minimal distributed key-value over the shared Upstash Redis REST client
 * (`redis.ts`), with an in-memory fallback when unconfigured — same posture as
 * rate-limit-store.ts. Used for single-use gate tokens, gate attempt
 * counting, and TOTP replay protection, which must all work across
 * serverless instances (per-instance Maps break claim + replay + throttle).
 *
 * This body is shared verbatim with apps/admin/src/lib/kv.ts (DEBT-003);
 * `npm run verify:lib-fork` fails if the two copies drift.
 */

import { redis } from "./redis";

type Entry = { value: string; expiresAt: number };

const memory = new Map<string, Entry>();

function memoryGet(key: string): string | null {
  const rec = memory.get(key);
  if (!rec) return null;
  if (Date.now() > rec.expiresAt) {
    memory.delete(key);
    return null;
  }
  return rec.value;
}

function memorySetNX(key: string, value: string, ttlSeconds: number): boolean {
  if (memoryGet(key) !== null) return false;
  if (memory.size > 5000) {
    const first = memory.keys().next().value;
    if (first !== undefined) memory.delete(first);
  }
  memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  return true;
}

function memoryDel(key: string): void {
  memory.delete(key);
}

/** SET key value EX ttl (overwrite). */
export async function kvSet(key: string, value: string, ttlSeconds: number): Promise<void> {
  if (!redis.isEnabled()) {
    memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
    return;
  }
  await redis.set(key, value, ttlSeconds);
}

/** SET key value EX ttl NX — true when this call won the key (single-use claim). */
export async function kvSetNX(key: string, value: string, ttlSeconds: number): Promise<boolean> {
  if (!redis.isEnabled()) return memorySetNX(key, value, ttlSeconds);
  return redis.setNX(key, value, ttlSeconds);
}

export async function kvGet(key: string): Promise<string | null> {
  if (!redis.isEnabled()) return memoryGet(key);
  return redis.get(key);
}

export async function kvDel(key: string): Promise<void> {
  if (!redis.isEnabled()) {
    memoryDel(key);
    return;
  }
  await redis.del(key);
}

/**
 * Atomic GET + DEL (SEC-022). Used to claim a single-use token: a separate GET
 * then DEL let two clients both read the value and both act on it, so the
 * token's "one-time" property was advisory. GETDEL makes the claim one round
 * trip with no interleaving window.
 *
 * The memory fallback is equally atomic — JS is single-threaded, and there is no
 * await between the read and the delete.
 */
export async function kvGetDel(key: string): Promise<string | null> {
  if (!redis.isEnabled()) {
    const value = memoryGet(key);
    if (value !== null) memoryDel(key);
    return value;
  }
  return redis.getDel(key);
}
