import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function env(name) {
  const raw = readFileSync(path.join(root, ".env.local"), "utf8");
  const m = raw.match(new RegExp(`^${name}=(.*)$`, "m"));
  return m ? m[1].trim() : "";
}

const databaseUrl = env("DATABASE_URL");
if (!databaseUrl) {
  console.error("DATABASE_URL missing from .env.local");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });

const MIGRATIONS = [
  {
    name: "2026-09-23-0001-subscription-pending-columns",
    statements: [
      `alter table public."User"
         add column if not exists "pendingSubscriptionId" text,
         add column if not exists "pendingPlanId" text
           check ("pendingPlanId" is null or "pendingPlanId" = any(array['FREE','PRO','ELITE'])),
         add column if not exists "pendingSinceAt" timestamptz;`,
      `create index if not exists "User_pendingSubscription_since_idx"
         on public."User" ("pendingSinceAt")
         where "pendingSubscriptionId" is not null;`,
      `comment on column public."User"."pendingSubscriptionId" is
         'Razorpay subscription id for a checkout pending webhook confirmation (cleared on activate or after 24h stale)';`,
      `comment on column public."User"."pendingPlanId" is
         'Plan id the pending subscription is for (resolved server-side from catalog, not client)';`,
      `comment on column public."User"."pendingSinceAt" is
         'When the pending checkout was initiated; stale pendings (>24h) are reconciled by cron';`,
    ],
  },
  {
    name: "20261005_pending_plan_change",
    statements: [
      `alter table public."User" add column if not exists "pendingPlanChangeTo" text null;`,
      `alter table public."User" add column if not exists "pendingPlanChangeAt" timestamptz null;`,
      `create index if not exists "User_pending_plan_change_idx"
         on public."User" ("pendingPlanChangeAt")
         where "pendingPlanChangeTo" is not null;`,
    ],
  },
  {
    name: "202610180001_atomic_subscription_pending_clear",
    file: "supabase/migrations/202610180001_atomic_subscription_pending_clear.sql",
  },
  {
    name: "202610180002_reconcile_stale_pending_checkouts",
    file: "supabase/migrations/202610180002_reconcile_stale_pending_checkouts.sql",
  },
];

async function apply() {
  for (const mig of MIGRATIONS) {
    if (mig.file) {
      await pool.query(readFileSync(path.join(root, mig.file), "utf8"));
    } else {
      for (const stmt of mig.statements) await pool.query(stmt);
    }
    console.log(`applied: ${mig.name}`);
  }
}

async function verifyColumns() {
  const { rows } = await pool.query(
    `select column_name from information_schema.columns
      where table_name = 'User'
        and column_name in ('pendingSubscriptionId','pendingPlanId','pendingSinceAt','pendingPlanChangeTo','pendingPlanChangeAt')
      order by column_name`
  );
  console.log(`pending columns present: ${rows.length}/5 -> ${rows.map((r) => r.column_name).join(", ")}`);
  return rows.length === 5;
}

async function verifyFunction() {
  const { rows } = await pool.query(
    `select pg_get_function_identity_arguments(p.oid) as args, pg_get_function_result(p.oid) as ret
       from pg_proc p
       join pg_namespace n on p.pronamespace = n.oid
      where p.proname = 'apply_subscription_event_with_pending_clear' and n.nspname = 'public'`
  );
  console.log(`function present: ${rows.length === 1} -> ${rows[0]?.args ?? "MISSING"} returns ${rows[0]?.ret ?? "?"}`);
  return rows.length === 1;
}

async function runTest() {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query(`
      do $$
      declare
        v_uid text := 'verify_' || floor(extract(epoch from now()))::text;
        v_result jsonb;
      begin
        insert into "User" (id, username, email, "role", plan, "planStatus",
                            "createdAt", "updatedAt",
                            "pendingSubscriptionId", "pendingPlanId", "pendingSinceAt")
        values (v_uid, v_uid, v_uid || '@getnayi.test', 'CREATOR', 'FREE', 'NONE',
                now(), now(),
                'sub_verify_' || v_uid, 'PRO', now());

        v_result := apply_subscription_event_with_pending_clear(
          v_uid, 'ACTIVATED', 'PRO', 'ACTIVE', 'verification_test', 'manual',
          'sub_verify_' || v_uid, '{}'::jsonb
        );

        assert (select plan from "User" where id = v_uid) = 'PRO', 'plan should be PRO';
        assert (select "planStatus" from "User" where id = v_uid) = 'ACTIVE', 'planStatus should be ACTIVE';
        assert (select "pendingSubscriptionId" from "User" where id = v_uid) is null, 'pendingSubscriptionId should be cleared';
        assert (select "pendingPlanId" from "User" where id = v_uid) is null, 'pendingPlanId should be cleared';
        assert (select "pendingSinceAt" from "User" where id = v_uid) is null, 'pendingSinceAt should be cleared';
        assert (select count(*) from "PlanEvent" where "userId" = v_uid and event = 'ACTIVATED') = 1,
               'exactly one PlanEvent should be written';
        assert v_result is not null, 'apply_plan_event result should be returned';

        raise notice 'VERIFICATION PASSED: plan=PRO status=ACTIVE pending cleared atomically';
      end; $$;
    `);
    await client.query("rollback");
    console.log("test transaction: PASSED (rolled back, no rows left behind)");
    return true;
  } catch (err) {
    await client.query("rollback").catch(() => {});
    console.error(`test transaction: FAILED -> ${err.message}`);
    return false;
  } finally {
    client.release();
  }
}

async function testFailureCase() {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(`
      do $$
      declare
        v_uid text := 'verify2_' || floor(extract(epoch from now()))::text;
      begin
        insert into "User" (id, username, email, "role", plan, "planStatus",
                            "createdAt", "updatedAt",
                            "pendingSubscriptionId", "pendingPlanId", "pendingSinceAt")
        values (v_uid, v_uid, v_uid || '@getnayi.test', 'USER', 'PRO', 'ACTIVE',
                now(), now(),
                'sub_verify2_' || v_uid, 'PRO', now());
        perform apply_subscription_event_with_pending_clear(
          v_uid, 'PAST_DUE', null, 'PAST_DUE', 'verification_test', 'manual',
          'sub_verify2_' || v_uid, '{}'::jsonb
        );
        assert (select "pendingSubscriptionId" from "User" where id = v_uid) is null,
               'pending must clear on a lifecycle event too';
        assert (select plan from "User" where id = v_uid) = 'PRO', 'plan must stay PRO on PAST_DUE';
      end; $$;
    `);
    await client.query("rollback");
    console.log("rollback-path test (PAST_DUE keeps plan, still clears pending): PASSED");
    return true;
  } catch (err) {
    await client.query("rollback").catch(() => {});
    console.error(`rollback-path test: FAILED -> ${err.message}`);
    return false;
  } finally {
    client.release();
  }
}

async function sweepStalePendings() {
  const before = await pool.query(
    `select count(*)::int as n from "User"
      where "pendingSubscriptionId" is not null
        and coalesce("pendingSinceAt", to_timestamp(0)) < now() - interval '24 hours'`
  );
  const { rows, error } = await pool.query(
    `select public.reconcile_subscriptions() as result`
  );
  if (error) throw error;
  const after = await pool.query(
    `select count(*)::int as n from "User"
      where "pendingSubscriptionId" is not null
        and coalesce("pendingSinceAt", to_timestamp(0)) < now() - interval '24 hours'`
  );
  console.log(
    `reconcile sweep: stale pending before=${before.rows[0].n} after=${after.rows[0].n} ` +
      `-> ${JSON.stringify(rows[0].result)}`
  );
  return after.rows[0].n === 0;
}

async function verifyReconcileContract() {
  const { rows } = await pool.query(
    `select prosrc from pg_proc p
       join pg_namespace n on p.pronamespace = n.oid
      where p.proname = 'reconcile_subscriptions' and n.nspname = 'public'`
  );
  const src = rows[0]?.prosrc ?? "";
  const hasSweep = src.includes("stalePendingCleared") && src.includes("pendingSubscriptionId");
  console.log(`reconcile_subscriptions carries the stale-pending sweep: ${hasSweep}`);
  return hasSweep;
}

try {
  await apply();
  const cols = await verifyColumns();
  const fn = await verifyFunction();
  const t1 = await runTest();
  const t2 = await testFailureCase();
  const contract = await verifyReconcileContract();
  const swept = await sweepStalePendings();
  if (cols && fn && t1 && t2 && contract && swept) {
    console.log("\nALL CHECKS PASSED");
  } else {
    console.log("\nSOME CHECKS FAILED");
    process.exitCode = 1;
  }
} catch (err) {
  console.error(`migration failed: ${err.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
