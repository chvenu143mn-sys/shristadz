#!/usr/bin/env node
// apply-park-orphans.mjs — apply 202611130001 (park orphaned profiles) and
// run the first sweep. Idempotent: re-running just re-scans and parks any
// remaining orphans. Requires DATABASE_URL in .env.local and the `pg` driver
// (install with: npm i --no-save pg).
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

const MIGRATION = path.join(root, "supabase/migrations/202611130001_park_orphaned_profiles.sql");

async function main() {
  // 1. apply the migration (idempotent)
  await pool.query(readFileSync(MIGRATION, "utf8"));
  console.log("applied: 202611130001_park_orphaned_profiles.sql");

  // 2. run the sweep
  const { rows } = await pool.query("select public.park_orphaned_profiles() as result");
  console.log("park result:", JSON.stringify(rows[0].result));

  // 3. verify the known orphan is anonymized
  const orphan = await pool.query(
    `select id, email, username, name, "accountStatus", "deletedAt" from public."User" where id = '780d60e0-9656-4e2a-81ea-854c1df05e0a'`
  );
  console.log("verified orphan row:", JSON.stringify(orphan.rows[0] ?? null));

  await pool.end();
}

main().catch((err) => {
  console.error("FAILED:", err.message);
  process.exit(1);
});
