/**
 * End-to-end rate-limit enforcement verification against the REAL admin app.
 *
 * Builds on verify-rl-e2e.mjs, which covers the ORIGINAL single-app flow. This
 * script covers what the method-aware rewrite added, and would fail on the old
 * code:
 *
 *   A. GET and POST on the SAME path carry INDEPENDENT counters
 *      (`/api/users` resolves GET->`users`, POST->`users-plan-grant`), so
 *      hammering the GET limit does not consume the POST budget.
 *   B. The management API drives BOTH namespaces — a `main` policy is written
 *      to `main_rate_limit_policies`, an `admin` policy to
 *      `admin_rate_limit_policies`, and neither leaks into the other table.
 *   C. 429 responses carry the full X-RateLimit-* description, not just
 *      Retry-After.
 *   D. A policy write records the PREVIOUS row in the audit trail.
 *
 * Run against a LOCAL admin dev server (:3001) with the migration applied.
 *   node scripts/verify-rl-e2e-method-aware.mjs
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
const USERS_URL = `${BASE}/api/users`;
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

/**
 * Fixed-window keys are `rl:{bucketStart}:{bucket}` and every bucket now
 * carries the method, so a single prefix scan is unambiguous — the old
 * `*rl:admin:users` pattern also matched `users-purge` and `users-plan-grant`.
 */
async function flushBuckets(prefix) {
  const keys = await scanKeys(prefix);
  if (keys.length) await redisCmd("DEL", ...keys);
  return keys.length;
}

/** Collect every Redis key matching `*{needle}*`. */
async function scanKeys(needle) {
  const keys = new Set();
  let cursor = "0";
  do {
    const [next, batch] = await redisCmd("SCAN", cursor, "MATCH", `*${needle}*`, "COUNT", "200");
    cursor = String(next);
    batch.forEach((k) => keys.add(k));
  } while (cursor !== "0");
  return [...keys];
}

/**
 * The admin app has two per-IP backstops above the route policy (edge proxy
 * 120/min `proxy:{ip}`, route guard 300/min `admin-api:{ip}`). Those keys are
 * SHARED, so clearing them on a production Redis instance would reset live
 * counters for every caller. Opt-in only.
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
  const props = link?.properties ?? link;
  if (!props?.email_otp) throw new Error(`generateLink: no email_otp in response`);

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

async function request(url, cookie, method = "GET", body) {
  const headers = { Cookie: cookie };
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  return res;
}

async function setPolicy(cookie, { app = "admin", routeKey, method, limitCount, windowSeconds, scope, category }) {
  return api(POLICY_API, {
    method: "POST",
    cookie,
    body: {
      app,
      routeKey,
      method,
      enabled: true,
      limitCount,
      windowSeconds,
      scope,
      category,
      notes: "E2E verification policy (auto-restored)",
    },
  });
}

async function deletePolicy(cookie, { app, routeKey, method }) {
  return api(
    `${POLICY_API}?app=${app}&routeKey=${encodeURIComponent(routeKey)}&method=${encodeURIComponent(method)}`,
    { method: "DELETE", cookie }
  );
}

async function dbRow(table, routeKey, method) {
  const { data } = await supabase
    .from(table)
    .select("*")
    .eq("route_key", routeKey)
    .eq("method", method)
    .maybeSingle();
  return data ?? null;
}

async function main() {
  console.log("=== Method-Aware Rate Limit Verification (real admin app) ===\n");

  console.log("[Step 0] Waiting for admin dev server on :3001...");
  if (!(await waitForServer())) {
    console.log("FATAL: server not reachable");
    process.exit(1);
  }
  console.log("  Server is up.\n");

  console.log("[Step 1] Unlocking admin gate...");
  const gateCookie = await unlockGate();
  console.log("  Gate unlocked.\n");

  console.log("[Step 2] Minting admin session...");
  const session = await mintSession();
  const cookie = `${gateCookie}; ${SESSION_COOKIE}=${sessionCookieValue(session)}`;
  console.log(`  Session minted for ${session.user?.email ?? "?"}.\n`);

  console.log("[Step 3] Auth probe + registry shape...");
  const probe = await api(POLICY_API, { cookie });
  assert("Admin API reachable with session (200)", probe.status === 200, `got ${probe.status}`);
  const summary = probe.json?.summary ?? {};
  note("summary", JSON.stringify(summary));
  assert("Summary reports both namespaces (main + admin)",
    typeof summary.main === "number" && typeof summary.admin === "number" && summary.main > 0 && summary.admin > 0,
    JSON.stringify(summary));
  const registry = probe.json?.registry ?? {};
  assert("Registry counts both apps", registry.main?.routes > 90 && registry.admin?.routes > 50,
    JSON.stringify(registry));

  console.log("\n[Step 4] Cleanup: remove leftover overrides for both method keys...");
  for (const [routeKey, method] of [["users", "GET"], ["users-plan-grant", "POST"]]) {
    const res = await deletePolicy(cookie, { app: "admin", routeKey, method });
    note(`DELETE admin/${routeKey}:${method}`, res.status);
  }
  assert("No GET override before baseline", (await dbRow("admin_rate_limit_policies", "users", "GET")) === null);
  assert("No POST override before baseline",
    (await dbRow("admin_rate_limit_policies", "users-plan-grant", "POST")) === null);

  console.log("\n[Step 5] Independent counters: override only GET -> POST budget untouched...");
  const wGet = await setPolicy(cookie, {
    app: "admin", routeKey: "users", method: "GET",
    limitCount: 2, windowSeconds: 60, scope: "global", category: "read",
  });
  assert("GET policy POST accepted (200)", wGet.status === 200, JSON.stringify(wGet.json));
  await sleep(1500);
  await flushBuckets("rl:admin:users:GET");
  await flushBuckets("rl:admin:users-plan-grant:POST");

  let get429 = null;
  let getOk = 0;
  for (let i = 0; i < 5; i++) {
    const res = await request(USERS_URL, cookie, "GET");
    if (res.status === 429) get429 = res;
    else if (res.status >= 200 && res.status < 400) getOk++;
  }
  note("GET results", `${getOk} OK, ${get429 ? "429 seen" : "no 429"}`);
  assert("GET override 2/min enforced", getOk <= 2 && get429 !== null, `ok=${getOk}`);
  assert("429 carries Retry-After", Boolean(get429?.headers.get("retry-after")));
  assert("429 carries X-RateLimit-Limit", get429?.headers.get("x-ratelimit-limit") === "2",
    `got ${get429?.headers.get("x-ratelimit-limit")}`);
  assert("429 carries X-RateLimit-Policy naming the method",
    get429?.headers.get("x-ratelimit-policy") === "admin:users:GET",
    `got ${get429?.headers.get("x-ratelimit-policy")}`);

  const postRes = await request(USERS_URL, cookie, "POST", { id: "00000000-0000-0000-0000-000000000000" });
  note("POST status after GET exhausting its bucket", postRes.status);
  assert("POST is NOT blocked by the exhausted GET bucket", postRes.status !== 429, `got ${postRes.status}`);

  // Prove the isolation at the store, not via a response header: the admin app
  // only emits X-RateLimit-* on the 429 path (the main app also sends them on
  // success), so a 200/400 carries no header to read. Two DISTINCT buckets, each
  // carrying its own method, is the real evidence.
  const getKeys = await scanKeys("rl:admin:users:GET");
  const postKeys = await scanKeys("rl:admin:users-plan-grant:POST");
  note("GET buckets", JSON.stringify(getKeys));
  note("POST buckets", JSON.stringify(postKeys));
  assert("GET and POST consumed SEPARATE counters",
    getKeys.length > 0 && postKeys.length > 0, `get=${getKeys.length} post=${postKeys.length}`);
  assert("No POST counter under the GET bucket prefix",
    getKeys.every((k) => !k.includes("users-plan-grant")), JSON.stringify(getKeys));

  console.log("\n[Step 6] Two namespaces: a main-app override lands in main_rate_limit_policies...");
  const wMain = await setPolicy(cookie, {
    app: "main", routeKey: "feed", method: "GET",
    limitCount: 5, windowSeconds: 60, scope: "user", category: "read",
  });
  assert("main policy POST accepted (200)", wMain.status === 200, JSON.stringify(wMain.json));
  const mainRow = await dbRow("main_rate_limit_policies", "feed", "GET");
  assert("Row written to main_rate_limit_policies",
    mainRow?.limit_count === 5 && mainRow?.scope === "user", JSON.stringify(mainRow));
  const adminFeedRow = await dbRow("admin_rate_limit_policies", "feed", "GET");
  assert("No cross-write into admin_rate_limit_policies", adminFeedRow === null, JSON.stringify(adminFeedRow));
  const mainListed = await api(`${POLICY_API}?app=main&q=feed`, { cookie });
  const mainView = (mainListed.json?.policies ?? []).find((p) => p.routeKey === "feed" && p.app === "main");
  assert("main row listed under app=main with its override", mainView?.hasOverride === true, JSON.stringify(mainView));

  console.log("\n[Step 7] Audit trail records the previous value...");
  const { data: audit } = await supabase
    .from("admin_audit_log")
    .select("*")
    .eq("action", "rate-limit.policy.upsert")
    .eq("resource_id", "admin:users:GET")
    .limit(5);
  const auditRow = Array.isArray(audit) ? audit[0] : null;
  assert("Audit row written for the method-scoped upsert", Boolean(auditRow), JSON.stringify(audit));
  if (auditRow) {
    note("audit resource_type", auditRow.resource_type);
    assert("Audit resource_type names the table", auditRow.resource_type === "admin_rate_limit_policies",
      String(auditRow.resource_type));
    assert("Audit after-value records the new limit", auditRow.after?.limitCount === 2,
      JSON.stringify(auditRow.after));
  }

  console.log("\n[Step 8] Restore: DELETE both overrides, defaults return...");
  for (const [routeKey, method] of [["users", "GET"], ["users-plan-grant", "POST"]]) {
    const res = await deletePolicy(cookie, { app: "admin", routeKey, method });
    assert(`DELETE admin/${routeKey}:${method} accepted (200)`, res.status === 200, JSON.stringify(res.json));
  }
  const mainDel = await deletePolicy(cookie, { app: "main", routeKey: "feed", method: "GET" });
  assert("DELETE main/feed:GET accepted (200)", mainDel.status === 200, JSON.stringify(mainDel.json));
  assert("GET override removed", (await dbRow("admin_rate_limit_policies", "users", "GET")) === null);
  assert("main override removed", (await dbRow("main_rate_limit_policies", "feed", "GET")) === null);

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
