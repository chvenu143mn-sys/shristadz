import { readFileSync } from "node:fs";
import pg from "pg";

const raw = readFileSync(".env.local", "utf8");
const url = raw.match(/^DATABASE_URL=(.*)$/m)[1].trim();

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
client.on("notice", (msg) => console.log("[postgres notice]", msg.message));
await client.connect();

// Live smoke test for apply_subscription_event_with_pending_clear().
//
//   node scripts/test-atomic-pending-function.mjs
//
// Runs the activation path against the real database inside a transaction that
// is always ROLLED BACK, so no row ever persists: PlanEvent is append-only
// (DELETE is trigger-blocked by design), which makes an in-block cleanup
// impossible and rollback the only safe discard.
//
// Schema notes (learned the hard way — keep these if you edit the block):
// - "User"."updatedAt" is NOT NULL with no default, so the insert must set it.
// - User_username_check requires ^[a-z0-9_]+$ and <=30 chars, so the epoch
//   suffix is floored to an integer (extract(epoch) yields a decimal dot).
// - username/email are unique per run so a crashed earlier run cannot collide.
//
// Requires DATABASE_URL in .env.local. Companion to
// scripts/apply-atomic-pending-migration.mjs, which covers the rollback path
// (PAST_DUE keeps plan, still clears pending) and the reconcile sweep.
const sql = `
DO $$
declare
  test_user_id text := 'test_' || extract(epoch from now())::text;
begin
  -- Setup: Create user with pending state
  insert into "User" (id, username, email, "role", plan, "planStatus",
                      "updatedAt", "pendingSubscriptionId", "pendingPlanId", "pendingSinceAt")
  values (test_user_id,
          'test_' || floor(extract(epoch from now()))::text,
          'test' || floor(extract(epoch from now()))::text || '@test.com',
          'USER', 'FREE', 'NONE',
          now(), 'sub_test', 'PRO', now());

  -- Apply the atomic function
  perform apply_subscription_event_with_pending_clear(
    test_user_id, 'ACTIVATED', 'PRO', 'ACTIVE', 'test', 'manual', 'sub_test', '{}'::jsonb
  );

  -- Verify results
  assert (select "plan" from "User" where id = test_user_id) = 'PRO';
  assert (select "planStatus" from "User" where id = test_user_id) = 'ACTIVE';
  assert (select "pendingSubscriptionId" from "User" where id = test_user_id) is null;
  assert (select "pendingPlanId" from "User" where id = test_user_id) is null;

  raise notice 'plan=% planStatus=% planRef=% pendingId=%',
    (select "plan" from "User" where id = test_user_id),
    (select "planStatus" from "User" where id = test_user_id),
    (select "planRef" from "User" where id = test_user_id),
    (select "pendingSubscriptionId" from "User" where id = test_user_id);

  raise notice 'VERIFICATION PASSED';
end;
$$;
`;

try {
  await client.query("BEGIN");
  const res = await client.query(sql);
  console.log("DO block executed, rowCount:", res.rowCount);
  // No in-block cleanup: PlanEvent is append-only (DELETE is trigger-blocked by
  // design), so the test row is discarded by rolling the transaction back.
  await client.query("ROLLBACK");
  console.log("transaction rolled back — nothing persisted");
} catch (err) {
  console.log("FAILED:", err.message);
  try { await client.query("ROLLBACK"); } catch {}
  process.exitCode = 1;
}

const leftover = await client.query(
  `select count(*)::int as n from "User" where id like 'test\\_%'`
);
console.log("leftover test users after cleanup:", leftover.rows[0].n);

const pe = await client.query(
  `select count(*)::int as n from "PlanEvent" where "userId" like 'test\\_%'`
);
console.log("leftover PlanEvents after cleanup:", pe.rows[0].n);

await client.end();
