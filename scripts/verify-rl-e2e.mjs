/**
 * End-to-end rate-limit enforcement verification against the REAL running admin app.
 *
 * Proves, without redeployment:
 *   1. A DB-backed policy override written via the admin API changes live enforcement.
 *   2. Requests over the configured limit get 429 + Retry-After + X-RateLimit-*.
 *   3. Tightening the limit tightens enforcement.
 *   4. Removing the override restores the hardcoded default.
 *   5. Policy writes are audited (admin_audit_log) with a real before-value.
 *   6. The management API lists BOTH namespaces (app=admin|main).
 *
 * Flow: gate unlock -> mint admin session (magiclink OTP via service role) ->
 * drive /api/admin-rate-limits POST/DELETE -> hammer /api/users -> count 429s.
 *
 * This is the legacy single-app flow, kept as a regression check. The target is
 * `/api/users` GET, which resolves to key `users` (default 60/min, scope admin).
 * The method-aware and two-namespace coverage lives in
 * `scripts/verify-rl-e2e-method-aware.mjs`; the main-app middleware path lives in
 * `scripts/verify-main-rl-e2e.mjs`.
 *
 * Usage: node scripts/verify-rl-e2e.mjs
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const raw = readFileSync("apps/admin/.env.local", "utf8").replace(/^\uFEFF/, "");
const get = (k) => {
  const line = raw.split(/\r?\n/).find((l) => l.startsWith(k + "="));
  return line ? line.slice(k.length + 1).trim() : undefined;
};

const SUPABASE_URL = get("NEXT_PUBLIC_SUPABASE_URL");
const SERVICE_KEY = get("SUPABASE_SERVICE_ROLE_KEY");
const ANON_KEY = get("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const REDIS_URL = get("UPSTASH_REDIS_REST_URL");
const REDIS_TOKEN = get("UPSTASH_REDIS_REST_TOKEN");
const GATE_KEY = get("ADMIN_ACCESS_KEY");
const ADMIN_EMAIL = "cvenu222@gmail.com";

const BASE = "http://localhost:3001";
const TEST_ROUTE = "users";
const TEST_METHOD = "GET";
const TEST_URL = `${BASE}/api/users`;
const POLICY_API = `${BASE}/api/admin-rate-limits`;
const PROJECT_REF = new URL(SUPABASE_URL).hostname.split(".")[0];
const SESSION_COOKIE = `sb-${PROJECT_REF}-auth-token`;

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

function note(label, value) {
  console.log(`  NOTE  ${label}: ${value}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Wait for the bucket window to roll over before a burst.
 *
 * The store is a FIXED window keyed on the wall-clock minute
 * (`rl:{minuteStartMs}:...`), so a burst longer than the time left in the
 * current minute is split across two windows and the tail is counted afresh -
 * a 60/min limit then reports ~70 OK / 0 blocked even though it is working.
 * Bounding concurrency bounds parallelism, not duration, so aligning to the
 * boundary is what makes the tally a measurement of the limit. Observed live in
 * the main-app E2E: identical bursts gave 60/10 mid-minute and 70/0 at 58.8s.
 */
async function alignToWindowStart(windowSeconds = 60) {
  const windowMs = windowSeconds * 1000;
  const now = Date.now();
  const nextStart = Math.ceil(now / windowMs) * windowMs;
  await sleep(Math.max(0, nextStart - now) + 250);
}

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

async function flushRouteBuckets(routeKey, method = TEST_METHOD) {
  // Redis store keys are fixed-window: rl:{bucketStart}:{bucket} where bucket
  // is now `rl:admin:{routeKey}:{METHOD}[:{ip|userId}]`. The method is part of
  // the bucket, so this prefix is unambiguous — the old `*rl:admin:users`
  // scan also matched the sibling keys `users-plan`, `users-purge`.
  const keys = new Set();
  let cursor = "0";
  do {
    const [next, batch] = await redisCmd(
      "SCAN",
      cursor,
      "MATCH",
      `*rl:admin:${routeKey}:${method}*`,
      "COUNT",
      "200"
    );
    cursor = String(next);
    batch.forEach((k) => keys.add(k));
  } while (cursor !== "0");
  const all = [...keys];
  if (all.length) await redisCmd("DEL", ...all);
  return all.length;
}

/**
 * The admin app has two per-IP backstops ABOVE the route policy: the edge proxy
 * (120/min, key `proxy:{ip}`) and rateLimitGuard (300/min, key `admin-api:{ip}`).
 * A long burst can eat into those budgets and mask the route policy under test.
 *
 * This is OPT-IN on purpose: `proxy:*` / `admin-api:*` are SHARED keys, so if the
 * local `.env.local` points at the production Upstash instance (the normal setup)
 * deleting them would reset live counters for every caller during the run. Only
 * set `RL_E2E_FLUSH_BACKSTOPS=1` when you are sure the Redis instance is
 * dedicated to this test.
 */
async function flushBackstops() {
  if (process.env.RL_E2E_FLUSH_BACKSTOPS !== "1") return 0;
  const keys = new Set();
  for (const pattern of ["*proxy:*", "*admin-api:*"]) {
    let cursor = "0";
    do {
      const [next, batch] = await redisCmd("SCAN", cursor, "MATCH", pattern, "COUNT", "200");
      cursor = String(next);
      batch.forEach((k) => keys.add(k));
    } while (cursor !== "0");
  }
  const all = [...keys];
  if (all.length) await redisCmd("DEL", ...all);
  return all.length;
}

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`${BASE}/gate`, { redirect: "manual" });
      if (res.status < 500) return true;
    } catch {}
    await sleep(1000);
  }
  return false;
}

async function unlockGate() {
  const res = await fetch(`${BASE}/gate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${GATE_KEY}` },
    redirect: "manual",
  });
  const location = res.headers.get("location") || "";
  const tokenMatch = location.match(/token=([^&]+)/);
  if (!tokenMatch) throw new Error(`gate unlock: no token (status=${res.status} location=${location})`);
  const gateRes = await fetch(`${BASE}/gate?token=${tokenMatch[1]}`, { redirect: "manual" });
  const setCookie = gateRes.headers.get("set-cookie") || "";
  const cookieMatch = setCookie.match(/gn_admin_gate=([^;]+)/);
  if (!cookieMatch) throw new Error(`gate cookie not set (status=${gateRes.status})`);
  return `gn_admin_gate=${cookieMatch[1]}`;
}

function sessionCookieValue(session) {
  return "base64-" + Buffer.from(JSON.stringify(session), "utf8").toString("base64url");
}

async function mintSession() {
  const adminCli = createClient(SUPABASE_URL, SERVICE_KEY);
  const { data: link, error: linkErr } = await adminCli.auth.admin.generateLink({
    type: "magiclink",
    email: ADMIN_EMAIL,
  });
  if (linkErr) throw new Error(`generateLink: ${linkErr.message}`);
  // GoTrue returns the OTP under `properties` (newer API shape)
  const props = link?.properties ?? link;
  if (!props?.email_otp) throw new Error(`generateLink: no email_otp in response (${Object.keys(link ?? {})})`);

  const anonCli = createClient(SUPABASE_URL, ANON_KEY);
  const { data: verified, error: verifyErr } = await anonCli.auth.verifyOtp({
    type: "magiclink",
    email: ADMIN_EMAIL,
    token: props.email_otp,
  });
  if (verifyErr || !verified?.session) {
    throw new Error(`verifyOtp: ${verifyErr?.message ?? "no session"}`);
  }
  return verified.session;
}

async function api(url, { method = "GET", cookie, body } = {}) {
  const headers = { Cookie: cookie };
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  let json = null;
  try {
    json = await res.json();
  } catch {}
  return { status: res.status, json, headers: res.headers };
}

/**
 * Hammer `url` `n` times and tally the outcomes.
 *
 * The admin app answers in ~700ms (proxy.ts ~260ms + application code ~400ms),
 * so 70 SEQUENTIAL requests take ~49s and straddle a fixed-window boundary: the
 * counter resets mid-burst and a 60/min limit can legitimately let 67 through.
 * That is a property of the fixed-window store, not a broken limit. Firing in
 * bounded waves keeps the whole burst inside one window, so the tally is a real
 * measurement of the limit under test.
 */
async function sendRequests(url, n, cookie, { concurrency = 1 } = {}) {
  let ok = 0;
  let blocked = 0;
  let retryAfter = null;
  let policyHeader = null;
  const statuses = [];
  for (let i = 0; i < n; i += concurrency) {
    const wave = Math.min(concurrency, n - i);
    const results = await Promise.all(
      Array.from({ length: wave }, () =>
        fetch(url, { headers: { Cookie: cookie }, redirect: "manual" })
      )
    );
    for (const res of results) {
      statuses.push(res.status);
      if (res.status === 429) {
        blocked++;
        retryAfter = res.headers.get("retry-after") ?? retryAfter;
        policyHeader = res.headers.get("x-ratelimit-policy") ?? policyHeader;
      } else if (res.status >= 200 && res.status < 400) {
        ok++;
      }
    }
  }
  return { ok, blocked, retryAfter, policyHeader, statuses };
}

async function setPolicyViaApi(cookie, { limitCount, windowSeconds, scope }) {
  return api(POLICY_API, {
    method: "POST",
    cookie,
    body: {
      app: "admin",
      routeKey: TEST_ROUTE,
      method: TEST_METHOD,
      enabled: true,
      limitCount,
      windowSeconds,
      scope,
      category: "sensitive",
      notes: "E2E verification policy (auto-restored)",
    },
  });
}

async function deletePolicyViaApi(cookie, method = TEST_METHOD) {
  return api(
    `${POLICY_API}?app=admin&routeKey=${TEST_ROUTE}&method=${method}`,
    { method: "DELETE", cookie }
  );
}

// The 202610290001 migration seeds a DISABLED `('users','*')` row so the admin
// UI can show defaults-vs-override. DELETE removes the exact (key, method) row,
// which is the GET row this script writes — the `*` seed survives, so it only
// needs healing on a DB where it is missing.
async function ensureDisabledSeedRow() {
  const existing = await getDbRow("*");
  if (existing) return;
  const { error } = await supabase
    .from("admin_rate_limit_policies")
    .upsert({
      route_key: TEST_ROUTE,
      method: "*",
      enabled: false,
      limit_count: 20,
      window_seconds: 60,
      scope: "admin",
      category: "write",
      notes: "User management — mutations. Default: ADMIN_WRITE (20/min).",
      updated_by: null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "route_key,method" });
  if (error) throw new Error(`ensureDisabledSeedRow: ${error.message}`);
}

async function getDbRow(method = TEST_METHOD) {
  const { data } = await supabase
    .from("admin_rate_limit_policies")
    .select("*")
    .eq("route_key", TEST_ROUTE)
    .eq("method", method)
    .maybeSingle();
  return data ?? null;
}

async function main() {
  console.log("=== End-to-End Rate Limit Verification (real admin app) ===\n");

  console.log("[Step 0] Waiting for admin dev server on :3001...");
  if (!(await waitForServer())) {
    console.log("FATAL: server not reachable");
    process.exit(1);
  }
  console.log("  Server is up.\n");

  console.log("[Step 1] Unlocking admin gate...");
  const gateCookie = await unlockGate();
  console.log("  Gate unlocked.\n");

  console.log("[Step 2] Minting admin session (magiclink OTP, no password change)...");
  const session = await mintSession();
  const cookie = `${gateCookie}; ${SESSION_COOKIE}=${sessionCookieValue(session)}`;
  console.log(`  Session minted for user ${session.user?.email ?? "?"} (expires ${new Date((session.expires_at ?? 0) * 1000).toISOString()}).\n`);

  console.log("[Step 3] Auth probe: GET /api/admin-rate-limits with session...");
  const probe = await api(POLICY_API, { cookie });
  assert("Admin API reachable with session (200)", probe.status === 200, `got ${probe.status}`);
  const policyCount = Array.isArray(probe.json?.policies) ? probe.json.policies.length : 0;
  const summary = probe.json?.summary ?? {};
  const registry = probe.json?.registry ?? {};
  console.log(`  Policies listed: ${policyCount}`);
  assert("Policy list covers both apps", policyCount >= 100, `got ${policyCount}`);
  assert("Summary reports main + admin rows",
    typeof summary.main === "number" && summary.main > 0 &&
    typeof summary.admin === "number" && summary.admin > 0,
    JSON.stringify(summary));
  assert("Registry reports both apps",
    registry.main?.routes > 90 && registry.admin?.routes > 50, JSON.stringify(registry));
  console.log();

  console.log("[Step 4] Cleanup: remove any leftover override for users:GET...");
  const preClean = await deletePolicyViaApi(cookie);
  note("DELETE status", preClean.status);
  await ensureDisabledSeedRow();
  const preRow = await getDbRow();
  assert("No ENABLED override before baseline",
    preRow === null || preRow.enabled === false, preRow ? JSON.stringify(preRow) : "");
  console.log();

  console.log("[Step 5] Baseline: NO override -> registry default 60/min, scope=admin...");
  const flushed0 = await flushRouteBuckets(TEST_ROUTE);
  note("flushed buckets", flushed0);
  note("flushed backstops", await flushBackstops());
  await alignToWindowStart(60);
  const baseline = await sendRequests(TEST_URL, 70, cookie, { concurrency: 10 });
  note("results", `${baseline.ok} OK, ${baseline.blocked} 429`);
  assert("Default limit enforced (~60 OK / ~10 blocked of 70)",
    baseline.ok >= 58 && baseline.ok <= 62 && baseline.blocked >= 5,
    `ok=${baseline.ok} blocked=${baseline.blocked}`);
  console.log();

  console.log("[Step 6] Write override via admin API: 3 req / 60s, scope=global...");
  const w1 = await setPolicyViaApi(cookie, { limitCount: 3, windowSeconds: 60, scope: "global" });
  assert("Policy POST accepted (200)", w1.status === 200, `got ${w1.status} ${JSON.stringify(w1.json)}`);
  let cacheMode = "immediate";
  await sleep(1500);
  await flushRouteBuckets(TEST_ROUTE);
  await flushBackstops();
  let limited = await sendRequests(TEST_URL, 8, cookie);
  if (limited.blocked < 1) {
    note("cache", "no 429 immediately after API write -> waiting 32s for TTL expiry and retrying");
    cacheMode = "ttl-only";
    await sleep(32_000);
    await flushRouteBuckets(TEST_ROUTE);
    limited = await sendRequests(TEST_URL, 8, cookie);
  }
  note("results", `${limited.ok} OK, ${limited.blocked} 429, Retry-After=${limited.retryAfter}`);
  assert("Override 3/min enforced (<=3 OK / >=4 blocked of 8)",
    limited.ok >= 1 && limited.ok <= 3 && limited.blocked >= 4,
    `ok=${limited.ok} blocked=${limited.blocked}`);
  assert("429 carries Retry-After header", limited.retryAfter !== null);
  assert("429 carries X-RateLimit-Policy=admin:users:GET",
    limited.policyHeader === "admin:users:GET", `got ${limited.policyHeader}`);
  note("cache invalidation via admin API", cacheMode);
  console.log();

  console.log("[Step 7] Tighten via admin API: 1 req / 60s, scope=global...");
  const w2 = await setPolicyViaApi(cookie, { limitCount: 1, windowSeconds: 60, scope: "global" });
  assert("Tighten POST accepted (200)", w2.status === 200, `got ${w2.status}`);
  await sleep(1500);
  note("flushed buckets", await flushRouteBuckets(TEST_ROUTE));
  await flushBackstops();
  let tighter = await sendRequests(TEST_URL, 5, cookie);
  if (tighter.ok > 1) {
    note("cache", "stale policy after tighten -> waiting 32s for TTL expiry and retrying");
    await sleep(32_000);
    await flushRouteBuckets(TEST_ROUTE);
    tighter = await sendRequests(TEST_URL, 5, cookie);
  }
  note("results", `${tighter.ok} OK, ${tighter.blocked} 429`);
  assert("Tightened limit enforced (1 OK / 4 blocked of 5)", tighter.ok === 1 && tighter.blocked >= 3,
    `ok=${tighter.ok} blocked=${tighter.blocked}`);
  console.log();

  console.log("[Step 8] Verify DB row + audit trail...");
  const row = await getDbRow();
  assert("DB row limit_count = 1", row?.limit_count === 1, `got ${row?.limit_count}`);
  assert("DB row enabled = true", row?.enabled === true, `got ${row?.enabled}`);
  assert("DB row scope = global", row?.scope === "global", `got ${row?.scope}`);
  assert("DB row method = GET (not a wildcard row)", row?.method === "GET", `got ${row?.method}`);
  assert("DB row updated_by = admin user id", row?.updated_by === session.user?.id,
    `got ${row?.updated_by}, expected ${session.user?.id}`);
  const { data: audit, error: auditErr } = await supabase
    .from("admin_audit_log")
    .select("*")
    .eq("action", "rate-limit.policy.upsert")
    .eq("resource_id", `admin:${TEST_ROUTE}:${TEST_METHOD}`)
    .order("created_at", { ascending: false })
    .limit(5);
  const auditRow = !auditErr && Array.isArray(audit) && audit.length > 0 ? audit[0] : null;
  assert("Audit row written for the method-scoped upsert", Boolean(auditRow),
    auditErr ? auditErr.message : JSON.stringify(audit));
  if (auditRow) {
    assert("Audit resource_type names the table",
      auditRow.resource_type === "admin_rate_limit_policies", String(auditRow.resource_type));
    // The FIRST write for a (route, method) has no prior row, so before=null is
    // correct. The tighten below (3 -> 1) is the write that must carry a real
    // snapshot of the previous limit, so look for one that does.
    const withBefore = (audit ?? []).find((r) => r.before && r.before.limit_count != null);
    assert("Audit records a real before-value snapshot on a subsequent write",
      Boolean(withBefore), `rows=${(audit ?? []).length} befores=${JSON.stringify((audit ?? []).map((r) => r.before))}`);
    if (withBefore) {
      note("before-value captured", `limit_count=${withBefore.before.limit_count}, window=${withBefore.before.window_seconds}`);
      assert("Before-value is the PREVIOUS limit, not the new one",
        withBefore.before.limit_count !== withBefore.after?.limitCount,
        `before=${withBefore.before.limit_count} after=${withBefore.after?.limitCount}`);
    }
  }
  console.log();

  console.log("[Step 9] Restore: remove override via admin API -> default returns...");
  const del = await deletePolicyViaApi(cookie);
  assert("Policy DELETE accepted (200)", del.status === 200, `got ${del.status} ${JSON.stringify(del.json)}`);
  const postRow = await getDbRow();
  assert("Override row removed from DB", postRow === null, postRow ? JSON.stringify(postRow) : "");
  const seedRow = await getDbRow("*");
  assert("Disabled wildcard seed row still present for 'users'",
    seedRow?.enabled === false, JSON.stringify(seedRow));
  await sleep(1500);
  note("flushed buckets", await flushRouteBuckets(TEST_ROUTE));
  await flushBackstops();
  const restored = await sendRequests(TEST_URL, 5, cookie);
  note("results", `${restored.ok} OK, ${restored.blocked} 429`);
  assert("Default policy active again (5/5 OK)", restored.ok === 5 && restored.blocked === 0,
    `ok=${restored.ok} blocked=${restored.blocked}`);
  console.log();

  console.log("=== RESULTS ===");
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
