/*
 * Behavioural validator for the delivery-ledger state machine (read-only).
 *
 * WHY THIS EXISTS
 * scripts/dry-run-migrations.mjs proves a migration SET *applies* — DDL parses,
 * constraints resolve, the set is idempotent. It proves nothing about what the
 * functions DO. A state machine can apply perfectly and still be wrong: claim
 * the wrong rows, fail to recover an expired lease, let a terminal state
 * regress, or silently no-op an acknowledgement.
 *
 * This script closes that gap for the 202610310003 ledger specifically. It
 * applies the migrations, seeds a synthetic notification + deliveries, and runs
 * the real RPCs against real Postgres, asserting the documented transitions.
 *
 * WHAT IT ASSERTS
 *   1. claim_notification_deliveries() claims PENDING rows and returns a token
 *   2. a claimed row is PROCESSING with a lease in the future
 *   3. complete_notification_delivery() with the WRONG token does not write
 *   4. ...with the CORRECT token moves to ACCEPTED and clears the claim
 *   5. ...with a NULL token still works (the non-leased sender path)
 *   6. an expired lease is recovered to RETRY_PENDING by the next claim
 *   7. expiry never touches an ACCEPTED row
 *   8. re-claiming cannot exceed the 5-attempt ceiling
 *
 * SAFETY
 * Everything runs inside ONE transaction that is ALWAYS rolled back, and every
 * row it needs is created inside that transaction. No existing row is read,
 * changed or deleted. The database is never left modified.
 *
 * Usage: node scripts/dry-run-ledger-behaviour.mjs
 * Exit:  0 = every assertion held, 1 = a real defect (or setup failure).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";

function env(name) {
  if (process.env[name]) return process.env[name];
  try {
    const text = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(new RegExp(`^\\s*${name}\\s*=\\s*(.*)$`));
      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    }
  } catch {
    // fall through to undefined
  }
  return undefined;
}

const MIGRATIONS = [
  "supabase/migrations/202610310001_notification_domain_extend.sql",
  "supabase/migrations/202610310002_device_registrations.sql",
  "supabase/migrations/202610310003_delivery_ledger.sql",
  "supabase/migrations/202610310004_provider_config.sql",
  "supabase/migrations/202610310005_push_queue_lease.sql",
];

let failures = 0;
function check(label, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    console.log(`  PASS  ${label}`);
  } else {
    failures++;
    console.log(`  FAIL  ${label}\n          expected ${e}\n          actual   ${a}`);
  }
}

const url = env("DATABASE_URL");
if (!url) {
  console.error("[ledger-behaviour] DATABASE_URL not found (env or .env.local)");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });

try {
  await client.connect();
  console.log("[ledger-behaviour] connected; everything below is rolled back\n");

  await client.query("begin");

  for (const f of MIGRATIONS) {
    await client.query(readFileSync(resolve(process.cwd(), f), "utf8"));
  }
  console.log("  ok    migrations applied inside the transaction\n");

  // Synthetic owner. All three FKs are satisfied inside this transaction:
  // push_subscriptions -> User, notification_deliveries -> push_subscriptions.
  // Nothing here can touch a real row, and everything is rolled back.
  const USER = "ledger-probe-user";
  const NOTIF = "ledger-probe-notification";

  await client.query(
    `insert into public."User" (id, email, username, "updatedAt")
     values ($1, 'ledger_probe@example.invalid', 'ledger_probe_user', now())
     on conflict (id) do nothing`,
    [USER]
  );

  let seq = 0;
  const seed = async (key) => {
    // `notification_deliveries_target_check` requires exactly one target id
    // for the kind: WEB_PUSH -> a subscription_id, FCM -> a registration_id.
    // `notification_deliveries_subscription_id_fkey` then requires that id to
    // be a real push_subscriptions row, so the probe creates its own parent.
    seq += 1;
    const subId = `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`;
    await client.query(
      `insert into public.push_subscriptions
         (id, user_id, endpoint, p256dh, auth_key)
       values ($1::uuid, $2, $3, 'probe-p256dh', 'probe-auth')
       on conflict (id) do nothing`,
      [subId, USER, `https://probe.invalid/${seq}`]
    );
    await client.query(
      `insert into public.notification_deliveries
         (notification_id, user_id, kind, subscription_id, provider, idempotency_key)
       values ($1, $2, 'WEB_PUSH', $3::uuid, 'webpush', $4)
       on conflict (idempotency_key) do nothing`,
      [NOTIF, USER, subId, key]
    );
    const r = await client.query(
      `select id from public.notification_deliveries where idempotency_key = $1`,
      [key]
    );
    return r.rows[0].id;
  };

  const stateOf = async (id) => {
    const r = await client.query(
      `select state, claim_token, attempts,
              (lease_expires_at is not null and lease_expires_at > now()) as lease_live,
              accepted_at is not null as has_accepted_at
         from public.notification_deliveries where id = $1`,
      [id]
    );
    return r.rows[0];
  };

  // ── 1 + 2: claiming ────────────────────────────────────────────────────
  const d1 = await seed("probe:claim");
  const claimed = await client.query(
    `select * from public.claim_notification_deliveries(200, 120)`
  );
  const claimedRow = claimed.rows.find((r) => r.id === d1);
  check("claim returns the seeded PENDING row", Boolean(claimedRow), true);

  const s1 = await stateOf(d1);
  check("claimed row is PROCESSING", s1.state, "PROCESSING");
  check("claimed row holds a live lease", s1.lease_live, true);
  check("claiming increments attempts to 1", s1.attempts, 1);
  const token = s1.claim_token;
  check("claimed row carries a claim token", typeof token, "string");

  // ── 3: wrong token must not write ──────────────────────────────────────
  const wrong = await client.query(
    `select public.complete_notification_delivery(
       $1, '00000000-0000-0000-0000-000000000000'::uuid, 'ACCEPTED') as ok`,
    [d1]
  );
  check("wrong claim token is rejected", wrong.rows[0].ok, false);
  check("state unchanged after a rejected ack", (await stateOf(d1)).state, "PROCESSING");

  // ── 4: correct token writes ────────────────────────────────────────────
  const right = await client.query(
    `select public.complete_notification_delivery($1, $2::uuid, 'ACCEPTED', 201) as ok`,
    [d1, token]
  );
  check("correct claim token is accepted", right.rows[0].ok, true);
  const s2 = await stateOf(d1);
  check("state is ACCEPTED", s2.state, "ACCEPTED");
  check("claim is released on completion", s2.claim_token, null);
  check("accepted_at is stamped", s2.has_accepted_at, true);

  // ── 5: null token is the documented non-leased sender path ─────────────
  const d2 = await seed("probe:nulltoken");
  await client.query(`select * from public.claim_notification_deliveries(200, 120)`);
  const nullAck = await client.query(
    `select public.complete_notification_delivery($1, null, 'RETRY_PENDING') as ok`,
    [d2]
  );
  check("null claim token is accepted (non-leased path)", nullAck.rows[0].ok, true);
  check("null-token ack moved the row", (await stateOf(d2)).state, "RETRY_PENDING");

  // ── 6: expired lease is recovered ──────────────────────────────────────
  const d3 = await seed("probe:lease");
  await client.query(`select * from public.claim_notification_deliveries(200, 120)`);
  // Force the lease into the past, as a crashed worker would leave it.
  await client.query(
    `update public.notification_deliveries
        set lease_expires_at = now() - interval '1 minute'
      where id = $1`,
    [d3]
  );
  check("row is PROCESSING before recovery", (await stateOf(d3)).state, "PROCESSING");
  await client.query(`select * from public.claim_notification_deliveries(200, 120)`);
  const s3 = await stateOf(d3);
  check("expired lease was recovered to PROCESSING (re-claimed)",
    ["PROCESSING", "RETRY_PENDING"].includes(s3.state), true);
  check("recovery increments attempts", s3.attempts >= 2, true);

  // ── 7: expiry must not touch ACCEPTED ──────────────────────────────────
  // d1 is ACCEPTED. Backdate it far past any TTL and sweep.
  await client.query(
    `update public.notification_deliveries set created_at = now() - interval '30 days'
      where id = $1`,
    [d1]
  );
  await client.query(`select public.expire_stale_notification_deliveries(72)`);
  check("ACCEPTED row survives the expiry sweep", (await stateOf(d1)).state, "ACCEPTED");

  // ── 8: attempt ceiling ─────────────────────────────────────────────────
  const d4 = await seed("probe:ceiling");
  // Drive it to the ceiling by claiming and resetting the lease each time.
  for (let i = 0; i < 8; i++) {
    await client.query(`select * from public.claim_notification_deliveries(200, 120)`);
    await client.query(
      `update public.notification_deliveries
          set lease_expires_at = now() - interval '1 minute'
        where id = $1`,
      [d4]
    );
  }
  const s4 = await stateOf(d4);
  check("attempts never exceed the 5 ceiling", s4.attempts <= 5, true);

  // ── 9: a terminal delivery must not regress ────────────────────────────
  // This is the defect the probe found: complete_notification_delivery() had
  // ONLY a claim-token check, no state guard, so the last ack to arrive won.
  // The live sender never leases (it always acks with a null token down this
  // same path) and the queue does retry, so a transient failure on a later
  // attempt would overwrite an ACCEPTED row that really did reach the
  // provider — destroying the record of a successful delivery.
  const d5 = await seed("probe:terminal");
  await client.query(
    `select public.complete_notification_delivery($1, null, 'ACCEPTED', 201)`,
    [d5]
  );
  check("terminal probe reached ACCEPTED", (await stateOf(d5)).state, "ACCEPTED");

  const regressed = await client.query(
    `select public.complete_notification_delivery($1, null, 'FAILED', 500) as ok`,
    [d5]
  );
  check("a terminal delivery refuses a later FAILED ack", regressed.rows[0].ok, false);
  check("...and its state is unchanged", (await stateOf(d5)).state, "ACCEPTED");

  const alsoRegressed = await client.query(
    `select public.complete_notification_delivery($1, null, 'RETRY_PENDING', 503) as ok`,
    [d5]
  );
  check("a terminal delivery refuses a later RETRY_PENDING ack", alsoRegressed.rows[0].ok, false);
  check("...and cannot be resurrected for a retry", (await stateOf(d5)).state, "ACCEPTED");

  // A non-terminal row must still accept a normal outcome.
  const d6 = await seed("probe:open");
  const openAck = await client.query(
    `select public.complete_notification_delivery($1, null, 'RETRY_PENDING', 503) as ok`,
    [d6]
  );
  check("a non-terminal delivery still accepts an outcome", openAck.rows[0].ok, true);

  await client.query("rollback");
  console.log("\n[ledger-behaviour] rolled back; database unchanged");
} catch (err) {
  failures++;
  console.error("[ledger-behaviour] ERROR:", err.message);
  try {
    await client.query("rollback");
    console.error("[ledger-behaviour] rolled back after error");
  } catch {
    // connection may already be gone
  }
} finally {
  try {
    await client.end();
  } catch {
    // ignore
  }
}

console.log(failures === 0 ? "\nALL ASSERTIONS HELD" : `\n${failures} ASSERTION(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
