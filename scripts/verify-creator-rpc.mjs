// Live RPC matrix for submit_creator_application_v2 (staging only).
//
// Usage: set `%TEMP%\supabase-token.txt` to a full-scope Supabase
// management token, then `node scripts/verify-creator-rpc.mjs`.
// Requires a staging creator account (default: staging.creator3.* fixture).
// Prints sanitized results; never prints secrets.
import fs from "node:fs";

const REF = process.env.STAGING_REF ?? "zgqlenwboqozrcpdkbvm";
const BASE = `https://${REF}.supabase.co`;
const CREATOR_EMAIL = process.env.STAGING_CREATOR_EMAIL ?? "staging.creator3.e9d1cf5c@example.com";
const CREATOR_PASSWORD = process.env.STAGING_CREATOR_PASSWORD ?? "StagingPass123!";

const tok = fs.readFileSync(process.env.TEMP + "\\supabase-token.txt", "utf8").trim();
const keys = await (await fetch(`https://api.supabase.com/v1/projects/${REF}/api-keys`, {
  headers: { Authorization: `Bearer ${tok}` },
})).json();
const anon = keys.find((k) => k.name === "anon").api_key;
const service = keys.find((k) => k.name === "service_role").api_key;

async function login(email, password) {
  const r = await fetch(`${BASE}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: anon, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const j = await r.json();
  return { status: r.status, token: j.access_token, user: j.user };
}

async function rpc(name, payload, key, bearer) {
  const r = await fetch(`${BASE}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${bearer}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  let body = null;
  try { body = await r.json(); } catch { body = await r.text(); }
  return { status: r.status, body };
}

async function getApplicationOf(userId) {
  const r = await fetch(
    `${BASE}/rest/v1/CreatorApplication?userId=eq.${userId}&order=createdAt.desc&limit=1&select=*`,
    { headers: { apikey: service, Authorization: `Bearer ${service}` } }
  );
  const rows = await r.json();
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

async function adminId() {
  const r = await fetch(`${BASE}/rest/v1/User?isAdmin=eq.true&select=id&limit=1`, {
    headers: { apikey: service, Authorization: `Bearer ${service}` },
  });
  const rows = await r.json();
  return Array.isArray(rows) && rows[0] ? rows[0].id : null;
}

const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });

const loginRes = await login(CREATOR_EMAIL, CREATOR_PASSWORD);
if (!loginRes.token || !loginRes.user) {
  console.log("FATAL: creator login failed", loginRes.status, JSON.stringify(loginRes.user));
  process.exit(1);
}
const at = loginRes.token;
const uid = loginRes.user.id;

const otherId = await adminId();
console.log("creator uid:", uid.slice(0, 8) + "…", "| other(admin) uid:", otherId ? otherId.slice(0, 8) + "…" : "(none)");

// --- 1. full submit ---
const full = await rpc("submit_creator_application_v2", {
  p_data: {
    p_user_id: uid,
    p_display_name: "Creator Three",
    p_tagline: "Beauty reviews",
    p_bio: "5 years",
    p_audience_size: "10k-50k",
    p_content_languages: ["english", "hindi"],
    p_content_formats: ["short_video"],
    p_publish_frequency: "weekly",
    p_motivation: "M1",
    p_equipment: "iPhone",
    p_portfolio_urls: ["https://example.com/a"],
  },
}, anon, at);
check("full submit 200", full.status === 200, JSON.stringify(full.body).slice(0, 120));
let row = await getApplicationOf(uid);
check("full persisted", !!row && row.audienceSize === "10k-50k" && row.motivation === "M1" && row.contentLanguages.length === 2, JSON.stringify([row?.audienceSize, row?.contentLanguages, row?.motivation]).slice(0, 160));

// --- 2. partial resubmit: omit multiple keys -> preserve ---
const partial = await rpc("submit_creator_application_v2", {
  p_data: { p_user_id: uid, p_display_name: "Creator Three", p_motivation: "M2" },
}, anon, at);
check("partial resubmit 200", partial.status === 200, JSON.stringify(partial.body).slice(0, 120));
row = await getApplicationOf(uid);
check("partial preserves omitted", !!row && row.audienceSize === "10k-50k" && row.publishFrequency === "weekly" && row.contentFormats.length === 1 && row.motivation === "M2", JSON.stringify([row?.audienceSize, row?.publishFrequency, row?.motivation]).slice(0, 160));

// --- 3. explicit null clears ---
const clear = await rpc("submit_creator_application_v2", {
  p_data: { p_user_id: uid, p_display_name: "Creator Three", p_tagline: null, p_content_languages: null },
}, anon, at);
check("explicit null clear 200", clear.status === 200, JSON.stringify(clear.body).slice(0, 120));
row = await getApplicationOf(uid);
check("null clears fields", !!row && row.tagline === null && row.contentLanguages === null, JSON.stringify([row?.tagline, row?.contentLanguages]).slice(0, 120));

// --- 4. supplied update ---
const upd = await rpc("submit_creator_application_v2", {
  p_data: { p_user_id: uid, p_display_name: "Creator Three", p_publish_frequency: "monthly", p_content_languages: [] },
}, anon, at);
check("update 200", upd.status === 200, JSON.stringify(upd.body).slice(0, 120));
row = await getApplicationOf(uid);
check("update applied", !!row && row.publishFrequency === "monthly" && Array.isArray(row.contentLanguages) && row.contentLanguages.length === 0, JSON.stringify([row?.publishFrequency, row?.contentLanguages]).slice(0, 120));

// --- 5. authorization: cross-user must fail ---
const cross = await rpc("submit_creator_application_v2", {
  p_data: { p_user_id: otherId, p_display_name: "stolen" },
}, anon, at);
check("cross-user P0001", cross.status === 400 && cross.body?.code === "P0001", JSON.stringify(cross.body).slice(0, 120));

// --- 6. service-role token: executes but auth.uid() null -> P0001 ---
const svc = await rpc("submit_creator_application_v2", {
  p_data: { p_user_id: otherId, p_display_name: "x" },
}, service, service);
check("service-role P0001", svc.status === 400 && svc.body?.code === "P0001", JSON.stringify(svc.body).slice(0, 120));

// --- 7. anon: rejected ---
const anonCall = await rpc("submit_creator_application_v2", {
  p_data: { p_user_id: otherId, p_display_name: "x" },
}, anon, "");
check("anon rejected", anonCall.status === 401 || anonCall.status === 42501, `status=${anonCall.status}`);

// --- 8. invalid enum -> 400 ---
const badEnum = await rpc("submit_creator_application_v2", {
  p_data: { p_user_id: uid, p_display_name: "Creator Three", p_audience_size: "1billion" },
}, anon, at);
check("invalid enum 400", badEnum.status === 400, JSON.stringify(badEnum.body).slice(0, 120));

// --- 9. GET returns screening fields ---
const me = await rpc("get_my_creator_application", {}, anon, at);
const meRow = Array.isArray(me.body) && me.body[0] ? me.body[0] : null;
check("GET new fields", me.status === 200 && !!meRow && "audienceSize" in meRow && "contentLanguages" in meRow && "portfolioUrls" in meRow, JSON.stringify({ status: me.status, keys: meRow ? Object.keys(meRow) : [] }).slice(0, 240));

// --- 10. old RPC removed: 404 / does not exist ---
const old = await rpc("submit_creator_application", { p_user_id: uid, p_display_name: "x" }, anon, at);
check("old RPC removed", old.status === 404 || old.status === 42501 || (old.body && old.body.code === "PGRST202"), `status=${old.status} body=${JSON.stringify(old.body).slice(0, 120)}`);

console.log(JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
