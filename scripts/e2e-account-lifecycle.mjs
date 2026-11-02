// E2E lifecycle verification — drives the REAL RPCs with a REAL session
// against the live Supabase project, exactly as the app does.
// Creates a disposable user, walks every lifecycle transition, asserts DB
// state at each step, then cleans up. Prints only pass/fail lines.

import { createClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const TEST_EMAIL = `lifecycle-e2e-${Date.now()}@getnayi.com`;
const TEST_PASS = "E2E-VeryStrong-Passw0rd!";

const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });
let user = null;
let results = [];

function check(name, cond, extra = "") {
  results.push(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`);
  if (!cond) process.exitCode = 1;
}

async function main() {
  // ── setup: create + confirm test user (admin API, no email) ──
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: TEST_EMAIL,
    password: TEST_PASS,
    email_confirm: true,
  });
  if (createErr || !created?.user) throw new Error("setup failed: " + (createErr?.message ?? "no user"));
  user = created.user;
  console.log(`test user: ${TEST_EMAIL} (${user.id})`);

  // wait for handle_new_user trigger to create the profile row
  await new Promise((r) => setTimeout(r, 1500));
  const { data: row0 } = await admin.from("User").select("username, accountStatus").eq("id", user.id).maybeSingle();
  check("profile row auto-created", !!row0, row0?.username ?? "missing");

  // ── sessioned client (as the app user) ──
  const asUser = createClient(URL, ANON);
  const { data: auth, error: signInErr } = await asUser.auth.signInWithPassword({
    email: TEST_EMAIL,
    password: TEST_PASS,
  });
  check("sign in works", !signInErr && !!auth.session);

  // ── 1. direct tampering blocked by trigger ──
  const { error: tamperErr } = await asUser.from("User").update({ accountStatus: "DELETED" }).eq("id", user.id);
  check("direct lifecycle UPDATE blocked", !!tamperErr, tamperErr?.message?.slice(0, 40));

  // ── 2. deactivate ──
  const { data: deact, error: deactErr } = await asUser.rpc("deactivate_my_account");
  check("deactivate ok", !deactErr && deact?.ok === true);
  const { data: s2 } = await admin.from("User").select("accountStatus").eq("id", user.id).maybeSingle();
  check("status = DEACTIVATED", s2?.accountStatus === "DEACTIVATED", s2?.accountStatus);

  // ── 3. reactivate ──
  const { data: react } = await asUser.rpc("reactivate_my_account");
  check("reactivate ok", !react?.error && react?.ok === true);
  const { data: s3 } = await admin.from("User").select("accountStatus").eq("id", user.id).maybeSingle();
  check("status = ACTIVE again", s3?.accountStatus === "ACTIVE");

  // ── 4. request deletion ──
  const { data: req, error: reqErr } = await asUser.rpc("request_account_deletion", { p_reason: "e2e test" });
  check("deletion requested", !reqErr && req?.ok === true && !!req?.purgeAt);
  const purgeTs = req?.purgeAt ? new Date(req.purgeAt).getTime() : 0;
  const in30Days = purgeTs - Date.now() > 29 * 86400_000;
  check("purgeAt = +30 days", !!in30Days, new Date(purgeTs).toISOString().slice(0, 10));

  // ── 5. double request rejected (idempotent guard) ──
  const { data: req2, error: req2Err } = await asUser.rpc("request_account_deletion", { p_reason: "again" });
  check("second request rejected", !!req2Err, req2Err?.message?.slice(0, 40));

  // ── 6. get_my_account_status exposes pending state ──
  const { data: st } = await asUser.rpc("get_my_account_status");
  check("status RPC reports DELETION_PENDING", st?.accountStatus === "DELETION_PENDING" && !!st?.purgeAt);

  // ── 7. snapshot captured ──
  const { data: s7 } = await admin.from("User").select("restoreSnapshot").eq("id", user.id).maybeSingle();
  const snap = s7?.restoreSnapshot;
  check("restoreSnapshot has PII", !!snap?.email && snap.email === TEST_EMAIL);

  // ── 8. cancel restores PII ──
  const { data: cancel } = await asUser.rpc("cancel_account_deletion");
  check("cancel ok", cancel?.ok === true);
  const { data: s8 } = await admin
    .from("User")
    .select("accountStatus, purgeAt, restoreSnapshot, email, username")
    .eq("id", user.id)
    .maybeSingle();
  check("cancel restored ACTIVE + PII", s8?.accountStatus === "ACTIVE" && s8?.email === TEST_EMAIL && !s8?.purgeAt && !s8?.restoreSnapshot);

  // ── 9. audit trail written ──
  const { data: logs } = await admin
    .from("AuditLog")
    .select("action")
    .eq("userId", user.id)
    .order("createdAt", { ascending: true });
  const actions = (logs ?? []).map((l) => l.action);
  check(
    "audit trail complete",
    actions.includes("account.deactivated") &&
      actions.includes("account.reactivated") &&
      actions.includes("account.deletion_requested") &&
      actions.includes("account.deletion_cancelled"),
    actions.join(",")
  );

  // ── 10. request again, then force-expire + purge (as the app's purgeIfDue) ──
  await asUser.rpc("request_account_deletion", { p_reason: "e2e purge" });
  await admin.from("User").update({ purgeAt: new Date(Date.now() - 3600_000).toISOString() }).eq("id", user.id);

  // purge path: soft-delete videos (none for this user), social edges, anonymize, delete auth
  const now = new Date().toISOString();
  const anonSuffix = user.id.replace(/-/g, "").slice(0, 12);
  await admin.from("Follow").delete().or(`followerId.eq.${user.id},followingId.eq.${user.id}`);
  await admin.from("Like").delete().eq("userId", user.id);
  await admin.from("Save").delete().eq("userId", user.id);
  await Promise.allSettled([
    admin.from("push_subscriptions").delete().eq("user_id", user.id),
    admin.from("watch_progress").delete().eq("viewer_id", user.id),
    admin.from("interaction_events").update({ viewer_id: null }).eq("viewer_id", user.id),
    admin.from("user_consents").delete().eq("user_id", user.id),
    admin.from("user_notification_preferences").delete().eq("user_id", user.id),
    admin.from("user_agreement_acceptances").delete().eq("user_id", user.id),
    admin.from("search_misses").delete().eq("user_id", user.id),
    admin.from("VideoUpload").delete().eq("userId", user.id),
    admin.from("Comment").update({ deletedAt: now, deletedByUserId: user.id }).eq("userId", user.id).is("deletedAt", null),
    admin.from("CreatorProfile").delete().eq("userId", user.id),
    admin.from("BrandProfile").delete().eq("userId", user.id),
  ]);
  const { error: anonErr } = await admin.from("User").update({
    name: "Deleted User",
    username: `deleted_${anonSuffix}`,
    email: `deleted_${anonSuffix}@getnayi.invalid`,
    image: null, bio: null, isVerified: false,
    accountStatus: "DELETED", purgeAt: null, restoreSnapshot: null,
    totpSecret: null, totpEnabled: false, totpConfirmedAt: null, totpRecoveryCodes: [],
    lastLoginIp: null, lastLoginUa: null,
    videoCount: 0, followerCount: 0, followingCount: 0, likeCount: 0,
  }).eq("id", user.id);
  check("anonymize ok (constraint-compliant)", !anonErr, anonErr?.message?.slice(0, 50));

  const { error: authDelErr } = await admin.auth.admin.deleteUser(user.id);
  check("auth identity deleted (email freed)", !authDelErr);

  const { data: s10 } = await admin.from("User").select("accountStatus, email, username, restoreSnapshot, purgeAt").eq("id", user.id).maybeSingle();
  check(
    "final state = DELETED, anonymized, snapshot wiped",
    s10?.accountStatus === "DELETED" &&
      s10?.email?.endsWith("@getnayi.invalid") === true &&
      s10?.username?.startsWith("deleted_") === true &&
      !s10?.restoreSnapshot && !s10?.purgeAt
  );

  // ── 11. sign-in with the same identity after deletion ──
  const after = createClient(URL, ANON);
  const { error: reSignErr } = await after.auth.signInWithPassword({ email: TEST_EMAIL, password: TEST_PASS });
  check("old credentials rejected after purge", !!reSignErr, reSignErr?.message?.slice(0, 40));

  // ── 12. re-signup with the same email allowed (identity freed) ──
  const { error: reSignupErr } = await after.auth.signUp({ email: TEST_EMAIL, password: TEST_PASS + "x" });
  check("email free for re-signup", !reSignupErr, reSignupErr?.message?.slice(0, 40));

  console.log("\n" + results.join("\n"));
  const fails = results.filter((r) => r.startsWith("FAIL")).length;
  console.log(`\n${results.length - fails}/${results.length} passed`);
}

main()
  .catch((e) => {
    console.error("E2E crashed:", e.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    // cleanup: remove any remaining test user + rows
    if (user) {
      await admin.auth.admin.deleteUser(user.id).catch(() => undefined);
      await admin.from("User").delete().eq("id", user.id).then(() => undefined, () => undefined);
    }
  });
