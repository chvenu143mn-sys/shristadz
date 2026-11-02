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

// Do not log any credential material — hostnames only.
const primary = env("DATABASE_URL");
if (!primary) {
  console.error("DATABASE_URL missing from .env.local");
  process.exit(1);
}

const u = new URL(primary);
const refFromUser = u.username.startsWith("postgres.") ? u.username.slice("postgres.".length) : null;
const refFromHost = u.hostname.match(/^db\.([^.]+)\.supabase\.co$/)?.[1] ?? null;
const ref = refFromUser ?? refFromHost;
const candidates = [];

candidates.push({
  label: `direct ${u.hostname}`,
  urlString: primary,
});
if (ref) {
  for (const region of ["ap-south-1", "us-east-1", "us-east-2", "eu-west-2", "ap-northeast-1"]) {
    const pooler = new URL(`${u.protocol}//aws-0-${region}.pooler.supabase.com:5432${u.pathname || "/postgres"}`);
    pooler.username = `postgres.${ref}`;
    pooler.password = decodeURIComponent(u.password);
    candidates.push({
      label: `pooler-${region}`,
      urlString: pooler.toString(),
    });
  }
}

async function probe(c) {
  const pool = new pg.Pool({
    connectionString: c.urlString,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 9000,
    max: 1,
  });
  try {
    const { rows } = await pool.query("select current_setting('server_version_num') as v");
    return { pool, version: rows[0].v };
  } finally {
    // keep pool open on success; close on failure
  }
}

let active = null;
for (const c of candidates) {
  const pool = new pg.Pool({
    connectionString: c.urlString,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 9000,
    max: 1,
  });
  try {
    const { rows } = await pool.query("select 1 as ok");
    if (rows[0]?.ok === 1) {
      console.log(`connection ok via ${c.label}`);
      active = pool;
      break;
    }
  } catch (err) {
    const msg = String(err?.message || err);
    console.log(`probe ${c.label}: ${msg.split("\n")[0].slice(0, 120)}`);
  }
  await pool.end().catch(() => {});
}

if (!active) {
  console.error("NO WORKING CONNECTION");
  process.exit(1);
}

const MIGRATION_FILE = "supabase/migrations/202610230001_onboarding_categories.sql";
await active.query(readFileSync(path.join(root, MIGRATION_FILE), "utf8"));
console.log("applied: 202610230001_onboarding_categories");

const checks = [];

const col = await active.query(
  `select data_type from information_schema.columns
    where table_schema = 'public' and table_name = 'User' and column_name = 'preferredCategories'`
);
checks.push({
  name: "User.preferredCategories exists",
  ok: col.rows.length === 1 && col.rows[0].data_type === "ARRAY",
  detail: col.rows.length ? col.rows[0].data_type : "missing",
});

const procs = await active.query(
  `select proargtypes::text as args, count(*)::int as n
     from pg_catalog.pg_proc
    where proname = 'complete_my_onboarding'
    group by proargtypes::text`
);
const sig = "3802 25 3802 1009"; // jsonb text jsonb text[]
const fourArg = procs.rows.find((r) => r.args === sig);
checks.push({
  name: "4-arg complete_my_onboarding present",
  ok: !!fourArg,
  detail: procs.rows.map((r) => `${r.args} x${r.n}`).join(" | ") || "none",
});
checks.push({
  name: "stale 3-arg overload dropped",
  ok: procs.rows.every((r) => r.args !== "3802 25 3802"),
  detail: procs.rows.map((r) => r.args).join(" | "),
});

const grants = await active.query(
  `select count(*)::int as n
     from information_schema.routine_privileges
    where specific_name like 'complete_my_onboarding%'
      and grantee in ('authenticated', 'service_role')
      and privilege_type = 'EXECUTE'`
);
checks.push({
  name: "execute granted to authenticated + service_role",
  ok: (grants.rows[0]?.n ?? 0) >= 2,
  detail: `rows=${grants.rows[0]?.n ?? 0}`,
});
// Supabase's default privileges grant EXECUTE directly to anon/authenticated/
// service_role on every new function (project-wide pre-existing shape; the RPC
// body guards auth.uid() itself). What this migration must guarantee: no bare
// PUBLIC entry in the proc ACL (every prior migration does revoke from public).
const aclRow = await active.query(
  `select proacl::text as a from pg_proc where proname = 'complete_my_onboarding'`
);
const aclText = aclRow.rows[0]?.a ?? "";
const hasPublicEntry = /[{,]=X/.test(aclText);
checks.push({
  name: "no PUBLIC acl entry (revoked from public)",
  ok: !hasPublicEntry,
  detail: aclText.slice(0, 120),
});

let fail = false;
for (const c of checks) {
  console.log(`${c.ok ? "OK  " : "FAIL"}  ${c.name} (${c.detail})`);
  if (!c.ok) fail = true;
}
if (fail) process.exitCode = 1;
await active.end();
