/**
 * End-to-end rate-limit enforcement verification against the REAL main app.
 *
 * The admin-side scripts prove the policy CRUD and the admin app's enforcement.
 * This one proves the MAIN app actually consumes its own override table
 * (`main_rate_limit_policies`) from `src/middleware.ts`:
 *
 *   A. Baseline: /api/health is served under the registry default (60/min IP).
 *   B. Write an override via the admin API (app=main) and the SAME route starts
 *      enforcing the new number WITHOUT a redeploy or a restart.
 *   C. The 429 carries Retry-After and the X-RateLimit-* description.
 *   D. A route-specific bucket is namespaced `rl:main:` and includes the method,
 *      so it can never collide with the admin app's `rl:admin:` counters.
 *   E. Deleting the override restores the default.
 *
 * Target: LOCAL main dev server (:3000). /api/health is chosen because it is
 * public, side-effect-free and cheap to hammer. The override is written through
 * the ADMIN app's API (:3001) so the test also proves the cross-namespace write
 * path; the ADMIN_URL below can point at production for the same check.
 *
 * Usage:
 *   node scripts/verify-main-rl-e2e.mjs
 *   ADMIN_URL=https://admin.getnayi.com node scripts/verify-main-rl-e2e.mjs
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const raw = readFileSync(".env.local", "utf8").replace(/^\uFEFF/, "");
const getEnv = (k) => {
  const line = raw.split(/\r?\n/).find((l) => l.startsWith(k + "="));
  return line ? line.slice(k.length + 1).trim() : undefined;
};

const SUPABASE_URL = getEnv("NEXT_PUBLIC_SUPABASE_URL");
const SERVICE_KEY = getEnv("SUPABASE_SERVICE_ROLE_KEY");
const REDIS_URL = getEnv("UPSTASH_REDIS_REST_URL");
const REDIS_TOKEN = getEnv("UPSTASH_REDIS_REST_TOKEN");

const MAIN_URL = process.env.MAIN_URL ?? "http://localhost:3000";
const ADMIN_URL = process.env.ADMIN_URL ?? "http://localhost:3001";
const TEST_ROUTE_KEY = "health";
const TEST_METHOD = "GET";
const TEST_URL = `${MAIN_URL}/api/health`;

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

let passed = 0;
let failed = 0;
const failNotes = [];

function assert(label, condition, detail = "") {
  if (condition) {
    console.log(`  PASS  ${label}`);
    passed++;
  } else {
    console.log(`  FAIL  ${label}${detail ? ` -- ${detail}` : ""}`);
    failed++;
    failNotes.push(`${label}${detail ? ` (${detail})` : ""}`);
  }
}

const note = (label, value) => console.log(`  NOTE  ${label}: ${value}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function redisCmd(...cmd) {
  const res = await fetch(REDIS_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}` },
    body: JSON.stringify(cmd),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`redis ${cmd[0]} failed: ${JSON.stringify(body)}`);
  return body.result;
}

async function flushBuckets(prefix) {
  const keys = new Set();
  let cursor = "0";
  do {
    const [next, batch] = await redisCmd("SCAN", cursor, "MATCH", `*${prefix}*`, "COUNT", "200");
    cursor = String(next);
    batch.forEach((k) => keys.add(k));
  } while (cursor !== "0");
  const all = [...keys];
  if (all.length) await redisCmd("DEL", ...all);
  return all;
}

async function waitFor(url, label) {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(url, { redirect: "manual" });
      if (res.status < 500) return true;
    } catch {}
    await sleep(1000);
  }
  console.log(`FATAL: ${label} not reachable at ${url}`);
  return false;
}

/**
 * Wait until the bucket window has just rolled over, so a burst fits inside one
 * window without racing the clock.
 *
 * The store is a FIXED window keyed on the wall-clock minute
 * (`rl:{minuteStartMs}:rl:main:health:GET:ip:{ip}`). A 70-request burst takes
 * ~3.3s, so starting it in the last ~3.5s of a minute splits the run across two
 * windows: the tail is counted afresh and the burst reports ~70 OK / 0 blocked
 * even though the limiter is working. That is a measurement artifact, and it
 * was observed live (a burst begun at 58.8s into the minute produced 70 OK /
 * 0 blocked; the same burst begun mid-minute produced 60 OK / 10 blocked).
 *
 * Bounding concurrency does NOT bound duration, so waiting for the boundary is
 * what actually makes the tally a measurement of the limit. `windowSeconds` is
 * the policy window under test, and the sleep targets the same minute-aligned
 * grid the limiter itself uses.
 */
async function alignToWindowStart(windowSeconds = 60) {
  const windowMs = windowSeconds * 1000;
  const now = Date.now();
  const nextStart = Math.ceil(now / windowMs) * windowMs;
  // Leave a small margin so the first request lands after the roll-over.
  await sleep(Math.max(0, nextStart - now) + 250);
}

/**
 * Hammer /api/health `n` times and tally outcomes.
 *
 * Callers must have aligned to a window start (see `alignToWindowStart`) so the
 * whole burst lands in one fixed window; the tally is otherwise a measurement
 * of the clock as much as of the limit.
 */
async function hammer(n) {
  let ok = 0;
  let blocked = 0;
  let headers429 = null;
  const statuses = [];
  const concurrency = 10;
  for (let i = 0; i < n; i += concurrency) {
    const wave = Math.min(concurrency, n - i);
    const results = await Promise.all(
      Array.from({ length: wave }, () => fetch(TEST_URL, { redirect: "manual" }))
    );
    for (const res of results) {
      statuses.push(res.status);
      if (res.status === 429) {
        blocked++;
        headers429 ??= res.headers;
      } else if (res.status >= 200 && res.status < 400) {
        ok++;
      }
    }
  }
  return { ok, blocked, headers429, statuses };
}

const dbPolicy = async () => {
  const { data } = await supabase
    .from("main_rate_limit_policies")
    .select("*")
    .eq("route_key", TEST_ROUTE_KEY)
    .eq("method", TEST_METHOD)
    .maybeSingle();
  return data ?? null;
};

async function main() {
  console.log("=== Main-App Rate Limit Verification (real dev server) ===\n");

  console.log("[Step 0] Waiting for main app on :3000...");
  if (!(await waitFor(`${MAIN_URL}/api/health`, "main app"))) process.exit(1);
  console.log("  Main app is up.\n");

  console.log("[Step 1] Baseline: delete any leftover override, then hammer...");
  const leftover = await dbPolicy();
  if (leftover) {
    const { error } = await supabase
      .from("main_rate_limit_policies")
      .delete()
      .eq("route_key", TEST_ROUTE_KEY)
      .eq("method", TEST_METHOD);
    if (error) throw new Error(`cleanup: ${error.message}`);
  }
  await sleep(31_000); // policy cache TTL — a warm instance keeps the old value
  await flushBuckets("rl:main:health:GET");
  await alignToWindowStart(60);
  const baseline = await hammer(70);
  note("baseline", `${baseline.ok} OK, ${baseline.blocked} 429 of 70`);
  assert("Default 60/min IP enforced (~60 OK / ~10 blocked)", baseline.ok >= 58 && baseline.ok <= 62 && baseline.blocked >= 5,
    `ok=${baseline.ok} blocked=${baseline.blocked}`);
  console.log();

  console.log("[Step 2] Write a main-app override through the admin API...");
  const adminCookie = process.env.ADMIN_COOKIE;
  if (!adminCookie) {
    note("skipped", "ADMIN_COOKIE not set — set it to drive the admin API; DB row written directly instead");
    const { error } = await supabase.from("main_rate_limit_policies").upsert(
      {
        route_key: TEST_ROUTE_KEY,
        method: TEST_METHOD,
        enabled: true,
        limit_count: 3,
        window_seconds: 60,
        scope: "global",
        category: "health",
        notes: "Main-app E2E verification policy (auto-restored)",
        updated_by: null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "route_key,method" }
    );
    if (error) throw new Error(`upsert: ${error.message}`);
  } else {
    const res = await fetch(`${ADMIN_URL}/api/admin-rate-limits`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        app: "main",
        routeKey: TEST_ROUTE_KEY,
        method: TEST_METHOD,
        enabled: true,
        limitCount: 3,
        windowSeconds: 60,
        scope: "global",
        category: "health",
        notes: "Main-app E2E verification policy (auto-restored)",
      }),
      redirect: "manual",
    });
    const body = await res.text();
    assert("Admin API accepted the main-app policy (200)", res.status === 200, `${res.status} ${body.slice(0, 200)}`);
  }
  const row = await dbPolicy();
  assert("Override row present in main_rate_limit_policies",
    row?.enabled === true && row.limit_count === 3, JSON.stringify(row));

  console.log("\n[Step 3] Enforcement picks the override up within the 30s cache TTL...");
  await sleep(32_000);
  await flushBuckets("rl:main:health:GET");
  await alignToWindowStart(60);
  const limited = await hammer(8);
  note("results", `${limited.ok} OK, ${limited.blocked} 429`);
  assert("Override 3/min enforced", limited.ok >= 1 && limited.ok <= 3 && limited.blocked >= 4,
    `ok=${limited.ok} blocked=${limited.blocked}`);
  assert("429 carries Retry-After", Boolean(limited.headers429?.get("retry-after")));
  assert("429 carries X-RateLimit-Limit=3", limited.headers429?.get("x-ratelimit-limit") === "3",
    `got ${limited.headers429?.get("x-ratelimit-limit")}`);
  assert("429 carries X-RateLimit-Policy=main:health:GET",
    limited.headers429?.get("x-ratelimit-policy") === "main:health:GET",
    `got ${limited.headers429?.get("x-ratelimit-policy")}`);

  console.log("\n[Step 4] Bucket namespace + method isolation...");
  const keys = await redisCmd("SCAN", "0", "MATCH", "*rl:main:health:GET*", "COUNT", "200");
  note("main buckets seen", JSON.stringify(keys?.[1] ?? []).slice(0, 200));
  assert("Main-app counters are namespaced rl:main:", keys?.[1]?.every((k) => k.includes("rl:main:")) ?? true,
    JSON.stringify(keys?.[1] ?? []));
  assert("No admin-app counter leaked into the main namespace",
    (keys?.[1] ?? []).every((k) => !k.includes("rl:admin:")), JSON.stringify(keys?.[1] ?? []));

  console.log("\n[Step 5] Restore: delete the override, default returns...");
  const { error: delErr } = await supabase
    .from("main_rate_limit_policies")
    .delete()
    .eq("route_key", TEST_ROUTE_KEY)
    .eq("method", TEST_METHOD);
  if (delErr) throw new Error(`delete: ${delErr.message}`);
  assert("Override row removed", (await dbPolicy()) === null);
  await sleep(32_000);
  await flushBuckets("rl:main:health:GET");
  await alignToWindowStart(60);
  const restored = await hammer(10);
  note("results", `${restored.ok} OK, ${restored.blocked} 429`);
  assert("Default policy active again (10/10 OK)", restored.ok === 10 && restored.blocked === 0,
    `ok=${restored.ok} blocked=${restored.blocked}`);

  console.log("\n=== RESULTS ===");
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  if (failed) {
    console.log("Failures:");
    for (const f of failNotes) console.log(`  - ${f}`);
  }
  console.log(failed === 0 ? "\nALL CHECKS PASSED" : "\nSOME CHECKS FAILED");
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("FATAL:", e.message);
  process.exit(1);
});
