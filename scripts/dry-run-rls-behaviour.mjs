/*
 * Behavioural check: do the two new tables actually deny anon/authenticated?
 *
 * WHY THIS EXISTS
 * The new tables carry an RLS deny-all policy, and the docs claim that means a
 * browser holding the public anon key cannot read FCM tokens or per-device
 * delivery history. Nothing has ever *tested* that claim — "RLS not
 * behaviourally tested" was listed as an open gap. A policy that exists is not
 * the same as a policy that denies.
 *
 * WHAT IT DOES
 * Applies the migrations, seeds a device registration and a delivery row, then
 * switches role to `anon` and to `authenticated` and attempts to read both
 * tables. A correct deny-all fails closed: either the role has no table
 * privilege at all, or RLS filters every row.
 *
 * SAFETY
 * One transaction, always rolled back; every row it needs is created inside it.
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
  } catch {}
  return undefined;
}

const MIGRATIONS = [
  "supabase/migrations/202610310001_notification_domain_extend.sql",
  "supabase/migrations/202610310002_device_registrations.sql",
  "supabase/migrations/202610310003_delivery_ledger.sql",
  "supabase/migrations/202610310004_provider_config.sql",
  "supabase/migrations/202610310005_push_queue_lease.sql",
];

const client = new pg.Client({ connectionString: env("DATABASE_URL"), ssl: { rejectUnauthorized: false } });

const results = [];
let harnessError = null;
const record = (label, denied, detail) => {
  results.push({ label, denied, detail });
  console.log(`  ${denied ? "PASS" : "FAIL"}  ${label}${detail ? ` (${detail})` : ""}`);
};

try {
  await client.connect();
  await client.query("begin");
  for (const f of MIGRATIONS) {
    await client.query(readFileSync(resolve(process.cwd(), f), "utf8"));
  }

  await client.query(
    `insert into public."User" (id,email,username,"updatedAt")
     values ('rls_probe_user','rls_probe@example.invalid','rls_probe_user',now())
     on conflict (id) do nothing`
  );
  await client.query(
    `insert into public.device_registrations
       (user_id, platform, provider, token, token_hash, status, last_seen_at)
     values ('rls_probe_user','ANDROID','fcm','SECRET-FCM-TOKEN-abcdefghijklmnop',
             encode(digest('SECRET-FCM-TOKEN-abcdefghijklmnop','sha256'),'hex'),'active',now())
     on conflict do nothing`
  );
  const sub = "00000000-0000-4000-8000-0000000000cc";
  await client.query(
    `insert into public.push_subscriptions (id,user_id,endpoint,p256dh,auth_key)
     values ($1::uuid,'rls_probe_user','https://probe.invalid/r','p','a') on conflict do nothing`,
    [sub]
  );
  await client.query(
    `insert into public.notification_deliveries
       (notification_id,user_id,kind,subscription_id,provider,idempotency_key)
     values ('rls-probe-notif','rls_probe_user','WEB_PUSH',$1::uuid,'web-push','rls:probe')
     on conflict (idempotency_key) do nothing`,
    [sub]
  );

  // Confirm the seed is visible to the owner connection (sanity).
  const seedDev = await client.query(`select count(*)::int as n from public.device_registrations`);
  const seedLed = await client.query(`select count(*)::int as n from public.notification_deliveries`);
  console.log(`\n  seeded: device_registrations=${seedDev.rows[0].n} notification_deliveries=${seedLed.rows[0].n}\n`);

  // ── report which gate exists, before probing it ────────────────────────
  // Two independent things can deny a client: the table PRIVILEGE, and RLS.
  // PostgreSQL reports both as 42501, so an error alone does not say which one
  // fired. Ask directly, so the probe result can be attributed honestly.
  const gates = [];
  for (const role of ["anon", "authenticated"]) {
    for (const table of ["device_registrations", "notification_deliveries"]) {
      const { rows: [p] } = await client.query(
        `select has_table_privilege($1, $2, 'SELECT') as can_select,
                has_table_privilege($1, $2, 'INSERT') as can_insert,
                (select relrowsecurity from pg_class where oid = $2::regclass) as rls_on`,
        [role, `public.${table}`]
      );
      gates.push({ role, table, ...p });
      console.log(
        `  gate  ${role} on ${table}: rls=${p.rls_on} select=${p.can_select} insert=${p.can_insert}`
      );
    }
  }
  const rlsOnEverywhere = gates.every((g) => g.rls_on === true);
  record("RLS enabled on both tables for the API roles", rlsOnEverywhere, rlsOnEverywhere ? "relrowsecurity=true" : "RLS OFF");

  // The deny policy must be RESTRICTIVE. A `permissive ... using (false)` policy
  // is OR'd away by any later permissive policy and protects nothing — the row
  // counts below cannot see the difference, because with RLS on and no OTHER
  // policy, both forms return 0 rows. This asserts the form itself.
  const { rows: policyRows } = await client.query(
    `select c.relname as table_name, p.polname as policy, p.polpermissive as permissive
       from pg_policy p
       join pg_class c on c.oid = p.polrelid
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relname in ('device_registrations','notification_deliveries')
      order by c.relname`
  );
  const nonRestrictive = policyRows.filter((p) => p.permissive === true);
  record(
    "deny policies are RESTRICTIVE (real defence-in-depth)",
    nonRestrictive.length === 0,
    nonRestrictive.length === 0
      ? policyRows.map((p) => p.policy).join(", ")
      : `${nonRestrictive.map((p) => `${p.table_name}.${p.policy}=permissive`).join(", ")} — OR'd away by any future allow policy`
  );

  // ── anon/authenticated: attempt to read the FCM token table ─────────────
  for (const role of ["anon", "authenticated"]) {
    for (const table of ["device_registrations", "notification_deliveries"]) {
      const gate = gates.find((g) => g.role === role && g.table === table);
      await client.query(`set local role ${role}`);
      let denied = false;
      let detail = "";
      try {
        const r = await client.query(`select * from public.${table}`);
        // Reaching here means we have table privilege; RLS must hide every row.
        denied = r.rows.length === 0;
        detail = r.rows.length === 0 ? "0 rows visible (RLS filtered)" : `${r.rows.length} ROWS LEAKED`;
      } catch (err) {
        denied = true;
        detail = `blocked by ${gate.can_select ? "RLS" : "missing SELECT privilege"}: ${err.code ?? ""} ${err.message}`.trim();
      } finally {
        await client.query(`reset role`);
      }
      record(`${role} SELECT public.${table}`, denied, detail);
    }
  }

  // ── anon/authenticated must not be able to write either ────────────────
  // NOTE: a rejected statement aborts the surrounding transaction, so each
  // write probe runs inside its own SAVEPOINT. Without that, the first denial
  // poisons the transaction and every later check reports a false failure.
  //
  // The token is UNIQUE PER ROLE. An earlier probe that succeeded (as it does
  // in the mutants) leaves its row behind, and a second attempt with the same
  // token would then fail on the unique index instead — which reads as "denied"
  // while proving nothing. A distinct token per role keeps every probe an
  // independent test of the policy.
  for (const role of ["anon", "authenticated"]) {
    await client.query("savepoint write_probe");
    await client.query(`set local role ${role}`);
    let denied = false;
    let detail = "";
    try {
      await client.query(
        `insert into public.device_registrations
           (user_id, platform, provider, token, token_hash, status, last_seen_at)
         values ('rls_probe_user','ANDROID','fcm', $1,
                 encode(digest($1::text,'sha256'),'hex'),'active',now())`,
        [`ATTACKER-TOKEN-${role}-abcdefghijkl`]
      );
      detail = "INSERT SUCCEEDED";
    } catch (err) {
      // A unique-violation would mean the probe collided with an earlier write,
      // not that the policy denied it — attribute it as inconclusive instead.
      const gate = gates.find((g) => g.role === role && g.table === "device_registrations");
      if (err.code === "23505") {
        denied = false;
        detail = `INCONCLUSIVE — collided with a prior write (${err.code}) rather than being denied`;
      } else {
        denied = true;
        detail = `blocked by ${gate.can_insert ? "RLS" : "missing INSERT privilege"}: ${err.code ?? ""} ${err.message}`.trim();
      }
      await client.query("rollback to savepoint write_probe");
    } finally {
      await client.query("reset role");
    }
    record(`${role} INSERT public.device_registrations`, denied, detail);
  }

  await client.query("rollback");
  console.log("\n[rls-behaviour] rolled back; database unchanged");
} catch (err) {
  harnessError = err;
  console.error("[rls-behaviour] ERROR:", err.message);
  try { await client.query("rollback"); } catch {}
} finally {
  try { await client.end(); } catch {}
}

const failed = results.filter((r) => !r.denied).length;
// An exception means the harness itself broke — that is NOT the same as "the
// policies denied access", and reporting success there would be a false green.
if (harnessError) {
  console.log(`\nINCONCLUSIVE — harness error before completion: ${harnessError.message}`);
  process.exit(1);
}
console.log(failed === 0 ? "\nALL CHECKS FAILED CLOSED" : `\n${failed} CHECK(S) LEAKED`);
process.exit(failed === 0 ? 0 : 1);
