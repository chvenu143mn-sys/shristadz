/*
 * Behavioural validation of the ledger FAN-OUT and its neighbours.
 *
 * WHY THIS EXISTS
 * `ensure_notification_deliveries` is the function that materialises the
 * per-device ledger - one row per active target - and it is the largest body in
 * the migration that nothing had ever executed. `dry-run-ledger-behaviour.mjs`
 * covers the claim/ack/expire cycle but never the fan-out, so the coverage table
 * in the test plan explicitly recorded the fan-out's idempotence as unproven.
 *
 * The fan-out is worth executing rather than reasoning about because it carries
 * the `fcm_enabled` gate. If that gate were wrong the ledger would report native
 * volume that was never attempted, and - the worse direction - flipping the
 * switch off would not stop rows accumulating. A static read cannot show either;
 * only calling the function can.
 *
 * Also executed here, because they share the same "never called" status and are
 * small enough to cover cheaply:
 *   - `suppress_notification_deliveries`  (the preference-off / no-target path)
 *   - `notification_delivery_stats`       (the admin aggregate)
 *   - both `touch_*_updated_at` triggers  (fired by real UPDATEs)
 *
 * SAFETY
 * One transaction, always rolled back. Every row is created inside it, and the
 * rollback is asserted by a post-rollback row census.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";

const t = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
const url = t.match(/^\s*DATABASE_URL\s*=\s*(.*)$/m)[1].trim().replace(/^["']|["']$/g, "");
const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });

const MIGRATIONS = [
  "supabase/migrations/202610310001_notification_domain_extend.sql",
  "supabase/migrations/202610310002_device_registrations.sql",
  "supabase/migrations/202610310003_delivery_ledger.sql",
  "supabase/migrations/202610310004_provider_config.sql",
  "supabase/migrations/202610310005_push_queue_lease.sql",
];

const USER_A = "00000000-0000-4000-8000-0000000000f1";
const USER_B = "00000000-0000-4000-8000-0000000000f2";

let harnessError = null;
const results = [];
const record = (label, ok, detail) => {
  results.push({ label, ok });
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` (${detail})` : ""}`);
};

try {
  await c.connect();
  await c.query("begin");
  for (const f of MIGRATIONS) await c.query(readFileSync(resolve(process.cwd(), f), "utf8"));

  for (const u of [USER_A, USER_B]) {
    await c.query(
      `insert into public."User" (id,email,username,"updatedAt")
       values ($1, $1 || '@example.invalid', 'fan_' || right($1, 8), now())
       on conflict (id) do nothing`,
      [u]
    );
  }

  // Two notifications per user: one to fan out, one to suppress.
  const notifA = "00000000-0000-4000-8000-0000000000a1";
  const notifA2 = "00000000-0000-4000-8000-0000000000a2";
  const notifB = "00000000-0000-4000-8000-0000000000b1";
  // The DB CHECK only accepts the lowercase `broadcast`; the uppercase form the
  // notification registry normalizes to is rejected here. That asymmetry is real
  // and is exactly why the registry lowercases before it compares - so the probe
  // uses the value the constraint actually allows.
  for (const [id, uid] of [[notifA, USER_A], [notifA2, USER_A], [notifB, USER_B]]) {
    await c.query(
      `insert into public."Notification" (id, "userId", type, title, body, "createdAt")
       values ($1, $2, 'broadcast', 'fanout probe', 'body', now())
       on conflict (id) do nothing`,
      [id, uid]
    );
  }

  // Call the fan-out without letting a failure abort the transaction, so each
  // assertion can attribute its own error.
  const fanout = async (notifId, userId) => {
    await c.query("savepoint fanout");
    try {
      const { rows: [r] } = await c.query(
        `select public.ensure_notification_deliveries($1,$2) as n`,
        [notifId, userId]
      );
      await c.query("release savepoint fanout");
      return { n: r.n, err: null };
    } catch (err) {
      await c.query("rollback to savepoint fanout");
      await c.query("release savepoint fanout");
      return { n: null, err };
    }
  };

  // ── seed two web subscriptions for A, one for B ──────────────────────────
  const seedSub = async (uid, endpoint) =>
    (
      await c.query(
        `insert into public.push_subscriptions (user_id, endpoint, p256dh, auth_key)
         values ($1, $2, 'p256dh-key', 'auth-key-value') returning id`,
        [uid, endpoint]
      )
    ).rows[0].id;

  const subA1 = await seedSub(USER_A, "https://fcm.googleapis.com/fcm/send/fan-a1");
  const subA2 = await seedSub(USER_A, "https://fcm.googleapis.com/fcm/send/fan-a2");
  await seedSub(USER_B, "https://fcm.googleapis.com/fcm/send/fan-b1");

  // ── seed: two ACTIVE devices for A, one of them REVOKED ──────────────────
  const upsertDevice = async (uid, token, status) => {
    const r = await c.query(
      `insert into public.device_registrations
         (user_id, platform, provider, token, token_hash, status, revoked_at)
       values ($1,'ANDROID','fcm',$2, encode(digest($2,'sha256'),'hex'), $3,
               case when $3 = 'revoked' then now() else null end)
       returning id`,
      [uid, token, status]
    );
    return r.rows[0].id;
  };
  const devActive = await upsertDevice(USER_A, "FAN-ACTIVE-TOKEN-abcdefgh", "active");
  await upsertDevice(USER_A, "FAN-REVOKED-TOKEN-abcdefg", "revoked");

  // ── 1. WEB_PUSH fan-out: one row per active subscription ────────────────
  const f1 = await fanout(notifA, USER_A);
  const n1 = { n: f1.n };
  if (f1.err) {
    record("first fan-out call succeeds", false, `${f1.err.code}: ${f1.err.message}`);
  }
  const { rows: webRows } = await c.query(
    `select kind, subscription_id, provider, state
       from public.notification_deliveries
      where notification_id=$1 and kind='WEB_PUSH' order by subscription_id`,
    [notifA]
  );
  record(
    "WEB_PUSH: one row per active browser subscription",
    n1.n === 2 && webRows.length === 2 && webRows.every((r) => r.provider === "web-push"),
    `count=${n1.n} rows=${webRows.length}`
  );
  record(
    "WEB_PUSH rows carry the subscription id and start PENDING",
    webRows.map((r) => r.subscription_id).sort().join(",") === [subA1, subA2].sort().join(",") &&
      webRows.every((r) => r.state === "PENDING"),
    `ids ok=${webRows.length === 2}, states=${[...new Set(webRows.map((r) => r.state))].join("/")}`
  );

  // ── 2. FCM fan-out is gated OFF by default (fcm_enabled = 'false') ───────
  // 0004 seeds fcm_enabled='false'. The fan-out must therefore create NO FCM
  // rows, even though an active device exists. This is the fail-closed contract.
  const { rows: [fcmOff] } = await c.query(
    `select count(*)::int n from public.notification_deliveries
      where notification_id=$1 and kind='FCM'`,
    [notifA]
  );
  record(
    "FCM: NO rows while fcm_enabled='false' (fail-closed)",
    fcmOff.n === 0,
    `fcm rows=${fcmOff.n} (active device exists: ${devActive !== null})`
  );

  // ── 3. flipping fcm_enabled ON creates FCM rows for ACTIVE devices only ──
  await c.query(`update public.app_setting set value='true' where key='fcm_enabled'`);
  const f2 = await fanout(notifA, USER_A);
  const n2 = { n: f2.n };
  const { rows: fcmOn } = await c.query(
    `select registration_id, provider, state from public.notification_deliveries
      where notification_id=$1 and kind='FCM'`,
    [notifA]
  );
  record(
    "FCM: exactly one row, for the ACTIVE device only",
    fcmOn.length === 1 && fcmOn[0].registration_id === devActive && fcmOn[0].provider === "fcm",
    `rows=${fcmOn.length} matches_active=${fcmOn[0]?.registration_id === devActive}`
  );

  // ── 4. idempotence: re-running does not duplicate, and reports the total ─
  const f3 = await fanout(notifA, USER_A);
  const n3 = { n: f3.n };
  const { rows: [total] } = await c.query(
    `select count(*)::int n from public.notification_deliveries where notification_id=$1`,
    [notifA]
  );
  record(
    "idempotent: re-running creates no duplicates",
    !f3.err && total.n === 3 && n3.n === 3,
    f3.err
      ? `the re-run raised ${f3.err.code}: ${f3.err.message}`
      : `total rows=${total.n} returned=${n3.n} (expected 2 web + 1 fcm)`
  );

  // ── 5. the return value is the notification's total, not this call's ────
  // Re-running after the first call returned 2, then 3 - it counts ALL rows for
  // the notification. A caller that treated it as "rows I just created" would
  // double-count; assert the documented meaning instead.
  record(
    "return value counts ALL rows for the notification",
    n1.n === 2 && n2.n === 3 && n3.n === 3,
    `first=${n1.n} after-fcm=${n2.n} rerun=${n3.n}`
  );

  // ── 6. no cross-user leakage: B's fan-out sees only B's targets ─────────
  // B has ONE web subscription and NO device row, so the only FCM switch state
  // that matters here is the one set above (enabled) - and B still gets 1 row.
  // That asymmetry is the point: the fan-out must not create an FCM row for a
  // user who has no registered device just because the switch is on.
  const fB = await fanout(notifB, USER_B);
  const nB = { n: fB.n };
  const { rows: [bRows] } = await c.query(
    `select count(*)::int n from public.notification_deliveries
      where notification_id=$1 and user_id=$2`,
    [notifB, USER_B]
  );
  const { rows: [aLeak] } = await c.query(
    `select count(*)::int n from public.notification_deliveries
      where notification_id=$1 and user_id <> $2`,
    [notifB, USER_B]
  );
  record(
    "fan-out is scoped to the user: B gets B's targets only",
    nB.n === 1 && bRows.n === 1 && aLeak.n === 0,
    `B rows=${bRows.n} foreign=${aLeak.n} (B has 1 web sub, 0 devices)`
  );

  // ── 7. suppress: only still-open rows move to SUPPRESSED ────────────────
  // Terminalise one row first, so suppression can be shown NOT to touch it.
  await c.query(
    `update public.notification_deliveries
        set state='ACCEPTED', accepted_at=now()
      where notification_id=$1 and kind='WEB_PUSH'
        and id = (select id from public.notification_deliveries
                   where notification_id=$1 and kind='WEB_PUSH' limit 1)`,
    [notifA]
  );
  const { rows: [supN] } = await c.query(
    `select public.suppress_notification_deliveries($1,'preference_off') as n`,
    [notifA]
  );
  const { rows: states } = await c.query(
    `select state, count(*)::int n from public.notification_deliveries
      where notification_id=$1 group by state order by state`,
    [notifA]
  );
  const byState = Object.fromEntries(states.map((r) => [r.state, r.n]));
  record(
    "suppress moves the 2 open rows only, leaving ACCEPTED untouched",
    supN.n === 2 && byState.ACCEPTED === 1 && byState.SUPPRESSED === 2,
    `returned=${supN.n} states=${JSON.stringify(byState)}`
  );
  const { rows: [reason] } = await c.query(
    `select final_failure_reason, claim_token
       from public.notification_deliveries
      where notification_id=$1 and state='SUPPRESSED' limit 1`,
    [notifA]
  );
  record(
    "suppressed rows record the reason and clear the claim",
    reason?.final_failure_reason === "preference_off" && reason?.claim_token === null,
    `reason=${reason?.final_failure_reason} claim=${reason?.claim_token}`
  );

  // ── 8. stats aggregate reflects the ledger ──────────────────────────────
  const { rows: [st] } = await c.query(`select public.notification_delivery_stats(24) as s`);
  const s = st.s;
  record(
    "stats returns a windowed per-state aggregate",
    s?.windowHours === 24 && s?.total === 4,
    `windowHours=${s?.windowHours} total=${s?.total} byState=${JSON.stringify(s?.byState)}`
  );
  record(
    "stats counts each state it just created",
    s?.byState?.ACCEPTED === 1 && s?.byState?.SUPPRESSED === 2 && s?.byState?.PENDING === 1,
    `ACCEPTED=${s?.byState?.ACCEPTED} SUPPRESSED=${s?.byState?.SUPPRESSED} PENDING=${s?.byState?.PENDING}`
  );

  // ── 9. the touch trigger fires on UPDATE ────────────────────────────────
  // Both tables use an identical `touch_*_updated_at` trigger. Execute them via
  // a real UPDATE rather than assuming the trigger is attached and working.
  // Park updated_at in the past, then UPDATE without naming it. The trigger must
  // pull it forward to the transaction clock. (now() is transaction-constant, so
  // comparing two reads within this transaction would always look identical.)
  const stale = "2000-01-01T00:00:00Z";
  await c.query(
    `update public.notification_deliveries set updated_at='${stale}'
       where notification_id=$1`,
    [notifB]
  );
  await c.query(
    `update public.notification_deliveries set last_error='trigger probe'
       where notification_id=$1`,
    [notifB]
  );
  const { rows: [ledgerAfter] } = await c.query(
    `select updated_at, transaction_timestamp() as txnow
       from public.notification_deliveries where notification_id=$1 limit 1`,
    [notifB]
  );
  record(
    "ledger touch trigger fires on UPDATE (moves updated_at off a stale value)",
    ledgerAfter.updated_at.getTime() === ledgerAfter.txnow.getTime() &&
      ledgerAfter.updated_at.getTime() > Date.parse(stale),
    `${stale} -> ${ledgerAfter.updated_at.toISOString()} (txnow=${ledgerAfter.txnow.toISOString()})`
  );

  await c.query(`update public.device_registrations set updated_at='${stale}' where id=$1`, [
    devActive,
  ]);
  await c.query(`update public.device_registrations set app_version='9.9.9' where id=$1`, [devActive]);
  const { rows: [devAfter] } = await c.query(
    `select updated_at, transaction_timestamp() as txnow
       from public.device_registrations where id=$1`,
    [devActive]
  );
  record(
    "device touch trigger fires on UPDATE (moves updated_at off a stale value)",
    devAfter.updated_at.getTime() === devAfter.txnow.getTime() &&
      devAfter.updated_at.getTime() > Date.parse(stale),
    `${stale} -> ${devAfter.updated_at.toISOString()} (txnow=${devAfter.txnow.toISOString()})`
  );

  // ── 10. service_role-only: the fan-out is not callable by authenticated ─
  await c.query("savepoint svc");
  try {
    await c.query("set local role authenticated");
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: USER_A, role: "authenticated" }),
    ]);
    await c.query(`select public.ensure_notification_deliveries($1,$2)`, [notifA, USER_A]);
    record("ensure_notification_deliveries is NOT callable by `authenticated`", false, "call SUCCEEDED");
  } catch (err) {
    record(
      "ensure_notification_deliveries is NOT callable by `authenticated`",
      err.code === "42501",
      `${err.code}: ${err.message}`
    );
  } finally {
    await c.query("rollback to savepoint svc");
    await c.query("reset role");
  }

  await c.query("rollback");

  // Prove the rollback actually undid everything.
  //
  // `notification_deliveries` is EXPECTED to exist: as of 2026-10-31 the
  // migrations are applied to production, so this script's in-transaction
  // `create table if not exists` is a no-op against an existing object and the
  // table correctly survives the rollback. The earlier version of this assertion
  // required `gone.n === 0`, which encoded the "write, do not apply" world and
  // now fails on a correctly-migrated database. What a rollback must guarantee is
  // that no PROBE ROW survives — the table's presence is the migration's doing,
  // not this script's.
  const { rows: [gone] } = await c.query(
    `select count(*)::int n from information_schema.tables
      where table_schema='public' and table_name='notification_deliveries'`
  );
  const { rows: [left] } = await c.query(
    `select
       (select count(*)::int from public."Notification"
         where id like '00000000-0000-4000-8000-0000000000%') as probe_notifs,
       (select count(*)::int from public.push_subscriptions
         where user_id like '00000000-0000-4000-8000-0000000000%') as probe_subs,
       (select count(*)::int from public."User"
         where id like '00000000-0000-4000-8000-0000000000%') as probe_users,
       (select count(*)::int from public.notification_deliveries
         where notification_id like '00000000-0000-4000-8000-0000000000%') as probe_deliveries`
  );
  record(
    "rollback left NO probe rows behind in any ledger table",
    gone.n === 1 &&
      left.probe_notifs === 0 &&
      left.probe_subs === 0 &&
      left.probe_users === 0 &&
      left.probe_deliveries === 0,
    `table_present=${gone.n} notifs=${left.probe_notifs} subs=${left.probe_subs} users=${left.probe_users} deliveries=${left.probe_deliveries} (a surviving probe ROW would be the leak)`
  );
  console.log("\n[fanout] rolled back; database unchanged");
} catch (err) {
  harnessError = err;
  console.error("[fanout] ERROR:", err.message);
  try { await c.query("rollback"); } catch {}
} finally {
  try { await c.end(); } catch {}
}

if (harnessError) {
  console.log(`\nINCONCLUSIVE - harness error: ${harnessError.message}`);
  process.exit(1);
}
const failed = results.filter((r) => !r.ok).length;
console.log(failed === 0 ? "\nALL ASSERTIONS HELD" : `\n${failed} ASSERTION(S) FAILED`);
process.exit(failed === 0 ? 0 : 1);
