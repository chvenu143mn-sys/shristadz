/**
 * End-to-end rate-limit enforcement verification against the REAL running admin app.
 *
 * Proves, without redeployment:
 *   1. A DB-backed policy override written via the admin API changes live enforcement.
 *   2. Requests over the configured limit get 429 + Retry-After.
 *   3. Tightening the limit tightens enforcement.
 *   4. Removing the override restores the hardcoded default.
 *   5. Policy writes are audited (admin_audit_log).
 *
 * Flow: gate unlock -> mint admin session (magiclink OTP via service role) ->
 * drive /api/admin-rate-limits POST/DELETE -> hammer /api/users -> count 429s.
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

async function flushRouteBuckets(routeKey) {
  // Redis store keys are fixed-window: rl:{bucketStart}:{bucket} where bucket
  // = rl:admin:{routeKey}[:{ip|userId}]. Scan both the exact bucket and the
  // identity-suffixed variants, excluding sibling keys (users-plan, users-purge).
  const patterns = [`*rl:admin:${routeKey}`, `*rl:admin:${routeKey}:*`];
  const keys = new Set();
  for (const pattern of patterns) {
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

async function sendRequests(url, n, cookie) {
  let ok = 0;
  let blocked = 0;
  let retryAfter = null;
  const statuses = [];
  for (let i = 0; i < n; i++) {
    const res = await fetch(url, { headers: { Cookie: cookie }, redirect: "manual" });
    statuses.push(res.status);
    if (res.status === 429) {
      blocked++;
      retryAfter = res.headers.get("retry-after") ?? retryAfter;
    } else if (res.status >= 200 && res.status < 400) {
      ok++;
    }
  }
  return { ok, blocked, retryAfter, statuses };
}

async function setPolicyViaApi(cookie, { limitCount, windowSeconds, scope }) {
  return api(POLICY_API, {
    method: "POST",
    cookie,
    body: {
      routeKey: TEST_ROUTE,
      method: "*",
      enabled: true,
      limitCount,
      windowSeconds,
      scope,
      category: "write",
      notes: "E2E verification policy (auto-restored)",
    },
  });
}

async function deletePolicyViaApi(cookie) {
  return api(`${POLICY_API}?routeKey=${TEST_ROUTE}&method=*`, { method: "DELETE", cookie });
}

// The migration seeds a DISABLED row for every route so the admin UI can show
// defaults-vs-override. DELETE removes the row entirely, so after the E2E
// override is gone we put the disabled seed row back (same values as
// supabase/migrations/202610290001_admin_rate_limit_policies.sql).
async function restoreSeedRow() {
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
  if (error) throw new Error(`restoreSeedRow: ${error.message}`);
}

async function getDbRow() {
  const { data } = await supabase
    .from("admin_rate_limit_policies")
    .select("*")
    .eq("route_key", TEST_ROUTE)
    .eq("method", "*")
    .maybeSingle();
  return data;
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
  console.log(`  Policies listed: ${policyCount}`);
  assert("Policy list covers all seeded routes (>= 60)", policyCount >= 60, `got ${policyCount}`);
  console.log();

  console.log("[Step 4] Cleanup: remove any leftover override for 'users'...");
  const preClean = await deletePolicyViaApi(cookie);
  note("DELETE status", preClean.status);
  await restoreSeedRow();
  const preRow = await getDbRow();
  assert("No ENABLED override before baseline (disabled seed only)",
    preRow === null || preRow.enabled === false, preRow ? JSON.stringify(preRow) : "");
  console.log();

  console.log("[Step 5] Baseline: NO override -> hardcoded default ADMIN_WRITE 20/min, scope=ip...");
  const flushed0 = await flushRouteBuckets(TEST_ROUTE);
  note("flushed buckets", flushed0);
  const baseline = await sendRequests(TEST_URL, 25, cookie);
  note("results", `${baseline.ok} OK, ${baseline.blocked} 429 (statuses: ${baseline.statuses.join(",")})`);
  assert("Default limit enforced (~20 OK / ~5 blocked of 25)", baseline.ok >= 19 && baseline.ok <= 20 && baseline.blocked >= 4,
    `ok=${baseline.ok} blocked=${baseline.blocked}`);
  console.log();

  console.log("[Step 6] Write override via admin API: 3 req / 60s, scope=global...");
  const w1 = await setPolicyViaApi(cookie, { limitCount: 3, windowSeconds: 60, scope: "global" });
  assert("Policy POST accepted (200)", w1.status === 200, `got ${w1.status} ${JSON.stringify(w1.json)}`);
  let cacheMode = "immediate";
  await sleep(1500);
  await flushRouteBuckets(TEST_ROUTE);
  let limited = await sendRequests(TEST_URL, 8, cookie);
  if (limited.blocked < 1) {
    note("cache", "no 429 immediately after API write -> waiting 32s for TTL expiry and retrying");
    cacheMode = "ttl-only";
    await sleep(32_000);
    await flushRouteBuckets(TEST_ROUTE);
    limited = await sendRequests(TEST_URL, 8, cookie);
  }
  note("results", `${limited.ok} OK, ${limited.blocked} 429, Retry-After=${limited.retryAfter}`);
  assert("Override 3/min enforced (3 OK / 5 blocked of 8)", limited.ok >= 1 && limited.ok <= 3 && limited.blocked >= 4,
    `ok=${limited.ok} blocked=${limited.blocked}`);
  assert("429 carries Retry-After header", limited.retryAfter !== null);
  note("cache invalidation via admin API", cacheMode);
  console.log();

  console.log("[Step 7] Tighten via admin API: 1 req / 60s, scope=global...");
  const w2 = await setPolicyViaApi(cookie, { limitCount: 1, windowSeconds: 60, scope: "global" });
  assert("Tighten POST accepted (200)", w2.status === 200, `got ${w2.status}`);
  await sleep(1500);
  note("flushed buckets", await flushRouteBuckets(TEST_ROUTE));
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
  assert("DB row updated_by = admin user id", row?.updated_by === session.user?.id,
    `got ${row?.updated_by}, expected ${session.user?.id}`);
  const { data: audit, error: auditErr } = await supabase
    .from("admin_audit_log")
    .select("*")
    .eq("action", "rate-limit.policy.upsert")
    .eq("resource_id", TEST_ROUTE)
    .limit(5);
  const auditRow = !auditErr && Array.isArray(audit) && audit.length > 0 ? audit[0] : null;
  assert("Audit row written for policy upsert", Boolean(auditRow),
    auditErr ? auditErr.message : JSON.stringify(audit));
  if (auditRow?.admin_id) note("audit admin_id matches session user", auditRow.admin_id === session.user?.id);
  console.log();

  console.log("[Step 9] Restore: remove override via admin API -> default returns...");
  const del = await deletePolicyViaApi(cookie);
  assert("Policy DELETE accepted (200)", del.status === 200, `got ${del.status} ${JSON.stringify(del.json)}`);
  const postRow = await getDbRow();
  assert("Override row removed from DB", postRow === null, postRow ? JSON.stringify(postRow) : "");
  await restoreSeedRow();
  const seedRow = await getDbRow();
  assert("Disabled seed row restored for 'users'", seedRow?.enabled === false && seedRow?.limit_count === 20,
    JSON.stringify(seedRow));
  const { count: finalCount } = await supabase
    .from("admin_rate_limit_policies")
    .select("*", { count: "exact", head: true });
  assert("Seed parity: table back to 65 rows", finalCount === 65, `got ${finalCount}`);
  await sleep(1500);
  note("flushed buckets", await flushRouteBuckets(TEST_ROUTE));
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
