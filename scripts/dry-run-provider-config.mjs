/*
 * Behavioural validation of the two remaining never-executed function bodies.
 *
 * WHY THIS EXISTS
 * The coverage table in the test plan named exactly three functions whose bodies
 * no validator had ever run: `notification_configuration_health`,
 * `expire_stale_push_queue`, and `mark_device_registration_expired`. The third is
 * now executed by `dry-run-device-rpc.mjs`. These are the last two.
 *
 * They are not equally interesting, and it is worth saying which is which:
 *
 *   notification_configuration_health - its ENTIRE documented contract is
 *     "never returns key material". That is a security property, and the only
 *     way to test a security property is to put real-looking secrets in the
 *     configuration and assert they do not appear in the output. A static read
 *     of the SQL can show that a key is not referenced; it cannot show what a
 *     future edit would leak. This asserts the actual returned bytes.
 *
 *   expire_stale_push_queue - a destructive sweep that settles queue rows as
 *     'dead'. The dangerous direction is over-reach: killing a row that is still
 *     useful, or one that is young, or one that has not exhausted its attempts.
 *     Each of those is a separate assertion, and each is a real way to silently
 *     stop delivering push.
 *
 * SAFETY
 * One transaction, always rolled back. The queue rows this seeds belong to probe
 * users and are asserted gone afterwards. No real queue row is touched: the
 * probes are inserted fresh inside the transaction.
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

const USER = "00000000-0000-4000-8000-0000000000e1";

let harnessError = null;
const results = [];
const record = (label, ok, detail) => {
  results.push({ label, ok });
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` (${detail})` : ""}`);
};

// Run a call behind a savepoint so a failure is attributed to the assertion that
// caused it rather than aborting the transaction and masking every later check.
const guarded = async (fn) => {
  await c.query("savepoint g");
  try {
    const out = await fn();
    await c.query("release savepoint g");
    return { out, err: null };
  } catch (err) {
    await c.query("rollback to savepoint g");
    await c.query("release savepoint g");
    return { out: null, err };
  }
};

// Sentinel secrets. These are the values that must never survive into the
// health payload. Chosen to be unmistakable if they ever leak.
const SENTINELS = {
  vapid_public_key: "SENTINEL_VAPID_PUBLIC_9f3a2b",
  edge_send_push_url: "https://SENTINEL-DISPATCH.example.invalid/send-push",
  push_dispatch_secret: "SENTINEL_DISPATCH_SECRET_c7d1e4",
  fcm_project_id: "SENTINEL-FCM-PROJECT-4417",
};

try {
  await c.connect();
  await c.query("begin");
  for (const f of MIGRATIONS) await c.query(readFileSync(resolve(process.cwd(), f), "utf8"));

  await c.query(
    `insert into public."User" (id,email,username,"updatedAt")
     values ($1, $1 || '@example.invalid', 'cfg_' || right($1, 8), now())
     on conflict (id) do nothing`,
    [USER]
  );

  // ── 1. health with NOTHING configured ────────────────────────────────────
  await c.query(
    `delete from public.app_setting
      where key in ('vapid_public_key','edge_send_push_url','push_dispatch_secret','fcm_project_id')`
  );
  const { out: bare, err: bareErr } = await guarded(async () =>
    (await c.query(`select public.notification_configuration_health() as h`)).rows[0].h
  );
  record(
    "health returns a well-formed payload with nothing configured",
    !bareErr &&
      bare?.webPush?.healthy === false &&
      bare?.nativeFcm?.enabled === false &&
      bare?.nativeFcm?.healthy === false,
    bareErr
      ? `${bareErr.code}: ${bareErr.message}`
      : `webPush.healthy=${bare?.webPush?.healthy} fcm.enabled=${bare?.nativeFcm?.enabled} fcm.healthy=${bare?.nativeFcm?.healthy}`
  );

  // ── 2. health with EVERYTHING configured ─────────────────────────────────
  // Upsert rather than insert: a real deployment may already carry some keys.
  for (const [key, value] of Object.entries(SENTINELS)) {
    await c.query(
      `insert into public.app_setting (key, value, updated_at) values ($1,$2,now())
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      [key, value]
    );
  }
  await c.query(`update public.app_setting set value='true' where key='fcm_enabled'`);

  const { out: configured, err: cfgErr } = await guarded(async () =>
    (await c.query(`select public.notification_configuration_health() as h`)).rows[0].h
  );
  record(
    "health reports healthy when all four settings and fcm_enabled are set",
    !cfgErr &&
      configured?.webPush?.healthy === true &&
      configured?.nativeFcm?.enabled === true &&
      configured?.nativeFcm?.healthy === true,
    cfgErr
      ? `${cfgErr.code}: ${cfgErr.message}`
      : `webPush.healthy=${configured?.webPush?.healthy} fcm.enabled=${configured?.nativeFcm?.enabled} fcm.healthy=${configured?.nativeFcm?.healthy}`
  );

  // ── 3. THE SECURITY ASSERTION: no sentinel may appear in the output ──────
  // Serialise the WHOLE payload and search the raw text. Checking named fields
  // would pass while a future edit added an extra field carrying the value;
  // this cannot.
  const serialised = JSON.stringify(configured ?? {});
  const leaked = Object.entries(SENTINELS).filter(([, v]) => serialised.includes(v));
  record(
    "health NEVER leaks key material (whole-payload sentinel scan)",
    !cfgErr && leaked.length === 0,
    leaked.length ? `LEAKED: ${leaked.map(([k]) => k).join(", ")}` : `scanned ${serialised.length} chars, 0 sentinels`
  );

  // The private dispatch secret is the one that must never be observable from
  // SQL. Assert the payload reports it as a boolean only.
  record(
    "dispatch secret is reported as a boolean, never a value",
    !cfgErr &&
      typeof configured?.webPush?.dispatchSecretConfigured === "boolean" &&
      configured.webPush.dispatchSecretConfigured === true,
    `type=${typeof configured?.webPush?.dispatchSecretConfigured} value=${configured?.webPush?.dispatchSecretConfigured}`
  );

  // Empty-string settings must read as NOT configured, not as present.
  await c.query(`update public.app_setting set value='' where key='vapid_public_key'`);
  const { out: blanked } = await guarded(async () =>
    (await c.query(`select public.notification_configuration_health() as h`)).rows[0].h
  );
  record(
    "an empty-string setting counts as NOT configured",
    blanked?.webPush?.vapidConfigured === false && blanked?.webPush?.healthy === false,
    `vapidConfigured=${blanked?.webPush?.vapidConfigured} healthy=${blanked?.webPush?.healthy}`
  );
  await c.query(
    `update public.app_setting set value=$1 where key='vapid_public_key'`,
    [SENTINELS.vapid_public_key]
  );

  // ── 4. counts: subs and devices are counted, not listed ──────────────────
  record(
    "health reports activeSubscriptions and activeDevices as counts",
    !cfgErr &&
      Number.isInteger(configured?.activeSubscriptions) &&
      Number.isInteger(configured?.activeDevices),
    `subs=${configured?.activeSubscriptions} devices=${configured?.activeDevices}`
  );

  // ── 5. expire_stale_push_queue ───────────────────────────────────────────
  // The ceiling is AGE-ONLY, and that is deliberate (migration 0005). An earlier
  // revision also required `attempts >= 5`, which made the sweep UNREACHABLE:
  // `process_push_queue` sets status='failed' in the same UPDATE that takes a row
  // to 5 attempts, so no row can ever be both open and exhausted. Any row still
  // open past the age ceiling is therefore settled, whatever its attempt count —
  // that is what implements the "maximum notification age" the header promises.
  const seed = async (id, status, attempts, ageHours) =>
    c.query(
      `insert into public.push_delivery_queue
         (id, notification_id, user_id, channel, status, attempts, created_at, next_attempt_at)
       values ($1::uuid, $2, $3, 'web', $4, $5, now() - make_interval(hours => $6), now())`,
      [id, `probe-${id.slice(-4)}`, USER, status, attempts, ageHours]
    );

  const IDS = {
    aged: "00000000-0000-4000-8000-000000000e01",
    youngExhausted: "00000000-0000-4000-8000-000000000e02",
    agedLowAttempts: "00000000-0000-4000-8000-000000000e03",
    alreadyDead: "00000000-0000-4000-8000-000000000e04",
  };

  await seed(IDS.aged, "pending", 6, 100); // old → settles
  await seed(IDS.youngExhausted, "pending", 6, 1); // too young → survives
  await seed(IDS.agedLowAttempts, "pending", 1, 100); // old → settles anyway (age-only)
  await seed(IDS.alreadyDead, "dead", 9, 200); // already terminal → untouched

  const { out: swept, err: sweepErr } = await guarded(async () =>
    (await c.query(`select public.expire_stale_push_queue(72) as n`)).rows[0].n
  );
  record(
    "expire_stale_push_queue runs and reports a count",
    !sweepErr && typeof swept === "number",
    sweepErr ? `${sweepErr.code}: ${sweepErr.message}` : `returned ${swept}`
  );

  const { rows: after } = await c.query(
    `select id, status, last_error, claim_token, claimed_at from public.push_delivery_queue
      where id = any($1::uuid[])`,
    [Object.values(IDS)]
  );
  const byId = Object.fromEntries(after.map((r) => [r.id, r]));

  record(
    "an aged row past the ceiling is settled as 'dead'",
    byId[IDS.aged]?.status === "dead",
    `status=${byId[IDS.aged]?.status}`
  );
  record(
    "a row that is exhausted but YOUNG survives (age is the gate, not attempts)",
    byId[IDS.youngExhausted]?.status === "pending",
    `status=${byId[IDS.youngExhausted]?.status} (1h old, needs >72h)`
  );
  record(
    "an aged row is settled even with attempts remaining (age-only ceiling)",
    byId[IDS.agedLowAttempts]?.status === "dead",
    `status=${byId[IDS.agedLowAttempts]?.status} (1 attempt, but 100h old)`
  );
  record(
    "an already-'dead' row is not re-processed or altered",
    byId[IDS.alreadyDead]?.status === "dead",
    `status=${byId[IDS.alreadyDead]?.status}`
  );
  record(
    "the sweep reports exactly the two aged rows it settled",
    swept === 2,
    `returned ${swept}, expected 2`
  );
  record(
    "a settled row records a reason and clears its lease",
    byId[IDS.aged]?.last_error === "expired" &&
      byId[IDS.aged]?.claim_token === null &&
      byId[IDS.aged]?.claimed_at === null,
    `reason=${byId[IDS.aged]?.last_error} claim=${byId[IDS.aged]?.claim_token}`
  );

  // ── 6. NOT NULL last_error is preserved, not overwritten ─────────────────
  // `coalesce(last_error, 'expired')` exists so that when the age-only sweep
  // settles a row which ALREADY recorded why it failed, that diagnosis survives.
  // The seeded row is old enough to be killed (so the coalesces path is the one
  // that runs); what we assert is that the killer reason does not overwrite the
  // pre-existing one.
  const IDS_ERR = "00000000-0000-4000-8000-000000000e05";
  await c.query(
    `insert into public.push_delivery_queue
       (id, notification_id, user_id, channel, status, attempts, created_at, next_attempt_at, last_error)
     values ($1::uuid, 'probe-err', $2, 'web', 'pending', 7, now() - make_interval(hours => 100), now(), 'provider_500')`,
    [IDS_ERR, USER]
  );
  await c.query(`select public.expire_stale_push_queue(72)`);
  const { rows: [kept] } = await c.query(
    `select last_error from public.push_delivery_queue where id=$1::uuid`,
    [IDS_ERR]
  );
  record(
    "an existing last_error is preserved rather than replaced",
    kept?.last_error === "provider_500",
    `last_error=${kept?.last_error} (expected provider_500, not 'expired')`
  );

  // ── 7. service_role-only ─────────────────────────────────────────────────
  for (const fn of [
    { name: "notification_configuration_health()", sql: `select public.notification_configuration_health()` },
    { name: "expire_stale_push_queue(72)", sql: `select public.expire_stale_push_queue(72)` },
  ]) {
    await c.query("savepoint svc");
    let code = null;
    let msg = null;
    try {
      await c.query("set local role authenticated");
      await c.query(`select set_config('request.jwt.claims', $1, true)`, [
        JSON.stringify({ sub: USER, role: "authenticated" }),
      ]);
      await c.query(fn.sql);
    } catch (err) {
      code = err.code;
      msg = err.message;
    } finally {
      await c.query("rollback to savepoint svc");
      await c.query("reset role");
    }
    record(
      `${fn.name} is NOT callable by \`authenticated\``,
      code === "42501",
      code ? `${code}: ${msg}` : "call SUCCEEDED"
    );
  }

  await c.query("rollback");

  const { rows: [left] } = await c.query(
    `select
       (select count(*)::int from public.push_delivery_queue
         where user_id like '00000000-0000-4000-8000-0000000000%') as probe_queue,
       (select count(*)::int from public."User"
         where id like '00000000-0000-4000-8000-0000000000%') as probe_users`
  );
  record(
    "rollback left NO probe rows behind",
    left.probe_queue === 0 && left.probe_users === 0,
    `queue=${left.probe_queue} users=${left.probe_users}`
  );
  console.log("\n[provider-config] rolled back; database unchanged");
} catch (err) {
  harnessError = err;
  console.error("[provider-config] ERROR:", err.message);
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
