# Shared Rate Limiter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Redis-backed `RateLimitStore` to `src/lib/rate-limit.ts` so counters are shared across autoscaled Vercel instances, with zero call-site changes.

**Architecture:** Extract the existing in-memory sliding-window Map into a `MemoryStore` class implementing a `RateLimitStore` interface. Add a `RedisRESTStore` (fixed window, plain `fetch`, no npm packages) that talks to Upstash/Vercel KV REST. Select the store at module load from env vars; falls back to memory when no Redis env vars are present. Keep the public API of `src/lib/rate-limit.ts` byte-identical so every route and server action is untouched.

**Tech Stack:** TypeScript, Next.js 14, plain `fetch()` (Upstash REST / Vercel KV REST protocol), Node 24 + `tsx` for the smoke test.

## Global Constraints

- Public API of `src/lib/rate-limit.ts` is frozen: `rateLimit`, `rateLimitedResponse`, `ipKey`, `ipKeyFromHeaders`, and every bucket constant (`LOGIN`, `SEARCH`, `ADMIN`, …). Zero call-site changes.
- `RateLimitStore` interface: `consume(key: string, limit: number, windowMs: number): Promise<{ ok: boolean; retryAfterMs?: number }>`.
- Store selection: `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`, else `KV_REST_API_URL` + `KV_REST_API_TOKEN` → Redis; otherwise memory. Evaluated once at module load.
- Redis mode is **fixed window** (bucket key `rl:{floor(now/windowMs)}:{key}`); memory mode is **sliding window** (unchanged).
- Redis REST pipeline (`INCR` + `TTL` in one request); only send `EXPIRE ... NX` when `TTL == -1`. No extra round trips.
- `retryAfterMs` in Redis mode is computed locally from the bucket end (`bucketEnd - now`) — never a second Redis call.
- The store file MUST NOT import from `next/server` (or anything server-only) so it runs under plain `node`/`tsx` for testing.
- No comments in code unless asked. No new npm dependencies.
- Verify with `npm run typecheck` and `npm run lint` in the repo root.

---

### Task 1: Write the smoke test for the store (fails — module doesn't exist yet)

**Files:**
- Create: `scripts/smoke-rate-limit.ts`

**Interfaces:**
- Consumes: nothing (defines the expected API contract: `MemoryStore`, `RedisRESTStore`, `createRateLimitStore` from `../src/lib/rate-limit-store`).
- Produces: the failing test that Tasks 2's implementation must make pass.

- [ ] **Step 1: Create the smoke test**

```ts
// scripts/smoke-rate-limit.ts
import assert from "node:assert";
import http from "node:http";
import {
  MemoryStore,
  RedisRESTStore,
  createRateLimitStore,
} from "../src/lib/rate-limit-store";

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function testMemoryStoreSlidingWindow() {
  const store = new MemoryStore();
  assert.equal((await store.consume("a", 2, 100)).ok, true);
  assert.equal((await store.consume("a", 2, 100)).ok, true);
  const blocked = await store.consume("a", 2, 100);
  assert.equal(blocked.ok, false);
  assert.ok((blocked.retryAfterMs ?? 0) > 0, "retryAfterMs should be > 0");
  await sleep(120); // window slides
  assert.equal((await store.consume("a", 2, 100)).ok, true);
  // separate keys are independent
  assert.equal((await store.consume("b", 2, 100)).ok, true);
}

async function testRedisStore() {
  const log: string[] = [];
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const cmds = JSON.parse(raw) as string[][];
      log.push(JSON.stringify(cmds));
      if (cmds.length === 2 && cmds[0][0] === "INCR" && cmds[1][0] === "TTL") {
        // first call: TTL -1 (fresh bucket) -> count 2 -> allowed (2 <= limit 2)
        const first = !log.some((l) => l.includes('"EXPIRE"'));
        if (first) {
          res.end(JSON.stringify([{ result: 2 }, { result: -1 }]));
        } else {
          res.end(JSON.stringify([{ result: 3 }, { result: 30 }]));
        }
      } else if (cmds.length === 1 && cmds[0][0] === "EXPIRE") {
        res.end(JSON.stringify([{ result: 1 }]));
      } else {
        res.end(JSON.stringify([{ result: null }]));
      }
    });
  });
  await new Promise<void>((r) => server.listen(0, r));
  const address = server.address() as { port: number };
  const store = new RedisRESTStore(`http://127.0.0.1:${address.port}`, "test-token");

  const first = await store.consume("k", 2, 60_000);
  assert.equal(first.ok, true, "count 2 with limit 2 is allowed");
  assert.ok(log.some((l) => l.includes('"EXPIRE"')), "EXPIRE NX sent when TTL is -1");

  const blocked = await store.consume("k", 2, 60_000);
  assert.equal(blocked.ok, false, "count 3 with limit 2 is blocked");
  assert.ok((blocked.retryAfterMs ?? 0) > 0, "retryAfterMs computed from bucket end");
  assert.ok(log.every((l) => l.includes(`rl:`)), "bucket keys are namespaced rl:");

  server.close();
}

async function testSelection() {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;
  assert.ok(createRateLimitStore() instanceof MemoryStore, "no env vars -> MemoryStore");

  process.env.KV_REST_API_URL = "http://127.0.0.1:1";
  process.env.KV_REST_API_TOKEN = "x";
  assert.ok(createRateLimitStore() instanceof RedisRESTStore, "KV env vars -> RedisRESTStore");
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;
}

async function main() {
  await testMemoryStoreSlidingWindow();
  await testRedisStore();
  await testSelection();
  console.log("smoke-rate-limit: PASS");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx tsx scripts/smoke-rate-limit.ts`
Expected: FAIL — `Cannot find module '../src/lib/rate-limit-store'` (or `MODULE_NOT_FOUND`).

---

### Task 2: Implement the store (`rate-limit-store.ts`)

**Files:**
- Create: `src/lib/rate-limit-store.ts`
- Test: `scripts/smoke-rate-limit.ts`

**Interfaces:**
- Consumes: nothing new (uses only Node/`fetch`/`process.env`).
- Produces: `type RateLimitResult`, `interface RateLimitStore`, `class MemoryStore`, `class RedisRESTStore`, `function createRateLimitStore(): RateLimitStore` — all consumed by Task 3.

- [ ] **Step 1: Create the store module**

```ts
export type RateLimitResult = { ok: boolean; retryAfterMs?: number };

export interface RateLimitStore {
  consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
}

const MAX_BUCKETS = 10_000;

/** Sliding-window store backed by an in-memory Map. Matches the original rateLimit() behavior exactly. */
export class MemoryStore implements RateLimitStore {
  private readonly buckets = new Map<string, number[]>();

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const now = Date.now();
    const cutoff = now - windowMs;
    const entries = this.buckets.get(key);

    if (entries) {
      const fresh = entries.filter((ts) => ts > cutoff);
      if (fresh.length >= limit) {
        fresh.push(now);
        this.buckets.set(key, fresh);
        return { ok: false, retryAfterMs: fresh[0] + windowMs - now };
      }
      fresh.push(now);
      this.buckets.set(key, fresh);
      return { ok: true };
    }

    if (this.buckets.size >= MAX_BUCKETS) {
      let oldestKey: string | undefined;
      let oldestTs = Infinity;
      for (const [k, v] of this.buckets) {
        const latest = v[v.length - 1] ?? Infinity;
        if (latest < oldestTs) {
          oldestTs = latest;
          oldestKey = k;
        }
      }
      if (oldestKey !== undefined) this.buckets.delete(oldestKey);
    }

    this.buckets.set(key, [now]);
    return { ok: true };
  }
}

/**
 * Fixed-window store over the Redis REST protocol (Upstash REST / Vercel KV REST),
 * plain fetch(), no npm packages. Bucket key: rl:{bucketStart}:{key}.
 */
export class RedisRESTStore implements RateLimitStore {
  constructor(
    private readonly url: string,
    private readonly token: string
  ) {}

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const now = Date.now();
    const bucketStart = Math.floor(now / windowMs) * windowMs;
    const bucketEnd = bucketStart + windowMs;
    const bucketKey = `rl:${bucketStart}:${key}`;
    const ttlSeconds = Math.max(1, Math.ceil((bucketEnd - now) / 1000));

    const [[countRaw], [ttlRaw]] = await this.pipeline([
      ["INCR", bucketKey],
      ["TTL", bucketKey],
    ]);
    const count = Number(countRaw);

    if (Number(ttlRaw) === -1) {
      await this.pipeline([["EXPIRE", bucketKey, ttlSeconds, "NX"]]);
    }

    if (count > limit) {
      return { ok: false, retryAfterMs: bucketEnd - now };
    }
    return { ok: true };
  }

  private async pipeline(commands: string[][]): Promise<Array<[unknown]>> {
    const res = await fetch(`${this.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
    });
    if (!res.ok) {
      throw new Error(`Redis REST pipeline failed: ${res.status}`);
    }
    const data = (await res.json()) as Array<{ result: unknown }>;
    return data.map((d) => [d.result]);
  }
}

/** Picks the store once at module load. Redis only when REST env vars are present. */
export function createRateLimitStore(): RateLimitStore {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (url && token) return new RedisRESTStore(url, token);
  return new MemoryStore();
}
```

- [ ] **Step 2: Run the test to verify it passes**

Run: `npx tsx scripts/smoke-rate-limit.ts`
Expected: `smoke-rate-limit: PASS` (exit 0). If the Redis sub-test fails, confirm the mock server correctly alternates `TTL -1` → `EXPIRE` → `TTL 30` responses.

- [ ] **Step 3: Commit**

```bash
git add src/lib/rate-limit-store.ts scripts/smoke-rate-limit.ts
git commit -m "feat(rate-limit): add MemoryStore + RedisRESTStore with module-load selection"
```

---

### Task 3: Wire `rate-limit.ts` to the store (public API unchanged)

**Files:**
- Modify: `src/lib/rate-limit.ts`
- Test: `scripts/smoke-rate-limit.ts`

**Interfaces:**
- Consumes: `createRateLimitStore` from `./rate-limit-store`.
- Produces: unchanged public API — `rateLimit`, `rateLimitedResponse`, `ipKey`, `ipKeyFromHeaders`, and all bucket constants remain exported from `src/lib/rate-limit.ts`.

- [ ] **Step 1: Replace the in-memory logic with the store**

Edit `src/lib/rate-limit.ts`:

1. Add the import at the top:
```ts
import { createRateLimitStore } from "./rate-limit-store";
```

2. Delete the module-level `const buckets = new Map<string, number[]>();` and `const MAX_BUCKETS = 10_000;` declarations.

3. Replace the entire body of `rateLimit` so the function reads:
```ts
export async function rateLimit(opts: { key: string; limit: number; windowMs: number }): Promise<{ ok: boolean; retryAfterMs?: number }> {
  return store.consume(opts.key, opts.limit, opts.windowMs);
}
```

4. Add the module-level singleton just above `rateLimit`:
```ts
const store = createRateLimitStore();
```

5. Leave `rateLimitedResponse`, `ipKey`, `ipKeyFromHeaders`, and every bucket constant untouched.

- [ ] **Step 2: Run the smoke test**

Run: `npx tsx scripts/smoke-rate-limit.ts`
Expected: `smoke-rate-limit: PASS` (exit 0).

- [ ] **Step 3: Typecheck and lint**

Run: `npm run typecheck`
Expected: no errors.

Run: `npm run lint`
Expected: no errors.

- [ ] **Step 4: Verify zero call sites changed**

Run: `git status`
Expected: only `src/lib/rate-limit.ts`, `src/lib/rate-limit-store.ts`, `scripts/smoke-rate-limit.ts` are new/modified. If any route or server-action file shows as modified, that file accidentally imported the store internals instead of the unchanged public API — revert that file.

- [ ] **Step 5: Commit**

```bash
git add src/lib/rate-limit.ts
git commit -m "refactor(rate-limit): delegate to RateLimitStore, keep public API identical"
```
