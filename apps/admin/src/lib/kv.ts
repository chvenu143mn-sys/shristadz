/**
 * Minimal distributed key-value over Upstash Redis REST (or KV aliases),
 * with an in-memory fallback when unconfigured  -  same posture as
 * rate-limit-store.ts. Used for single-use gate tokens, gate attempt
 * counting, and TOTP replay protection, which must all work across
 * serverless instances (per-instance Maps break claim + replay + throttle).
 *
 * This body is shared verbatim with apps/admin/src/lib/kv.ts (DEBT-003);
 * `npm run verify:lib-fork` fails if the two copies drift.
 */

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

function restConf(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

async function restCall(command: string[]): Promise<unknown> {
  const conf = restConf();
  if (!conf) throw new Error("KV not configured");
  const res = await fetch(`${conf.url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${conf.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([command]),
    signal: AbortSignal.timeout(2500),
  });
  if (!res.ok) throw new Error(`KV REST failed: ${res.status}`);
  const data = (await res.json()) as Array<{ result: unknown }>;
  return data[0]?.result;
}

/** SET key value EX ttl (overwrite). */
export async function kvSet(key: string, value: string, ttlSeconds: number): Promise<void> {
  try {
    await restCall(["SET", key, value, "EX", String(ttlSeconds)]);
  } catch {
    memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }
}

/** SET key value EX ttl NX  -  true when this call won the key (single-use claim). */
export async function kvSetNX(key: string, value: string, ttlSeconds: number): Promise<boolean> {
  try {
    const result = await restCall(["SET", key, value, "EX", String(ttlSeconds), "NX"]);
    return result === "OK";
  } catch {
    return memorySetNX(key, value, ttlSeconds);
  }
}

export async function kvGet(key: string): Promise<string | null> {
  try {
    const result = await restCall(["GET", key]);
    return typeof result === "string" ? result : null;
  } catch {
    return memoryGet(key);
  }
}

export async function kvDel(key: string): Promise<void> {
  try {
    await restCall(["DEL", key]);
  } catch {
    memoryDel(key);
  }
}

/**
 * Atomic GET + DEL (SEC-022). Used to claim a single-use token: a separate GET
 * then DEL let two clients both read the value and both act on it, so the
 * token's "one-time" property was advisory. GETDEL makes the claim one round
 * trip with no interleaving window.
 *
 * The memory fallback is equally atomic  -  JS is single-threaded, and there is no
 * await between the read and the delete.
 */
export async function kvGetDel(key: string): Promise<string | null> {
  try {
    const result = await restCall(["GETDEL", key]);
    return typeof result === "string" ? result : null;
  } catch {
    const value = memoryGet(key);
    if (value !== null) memoryDel(key);
    return value;
  }
}
