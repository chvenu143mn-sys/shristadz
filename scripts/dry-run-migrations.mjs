/*
 * Dry-run validator for hand-authored migrations (read-only).
 *
 * WHY THIS EXISTS
 * Migrations in this repo are hand-applied via the SQL editor. A syntax error,
 * a bad column reference, a missing function overload or a constraint name typo
 * is therefore discovered *during* a manual production edit — the worst
 * possible moment. Nothing else in the toolchain parses SQL: tsc and eslint do
 * not see it, and there is no ORM to check it.
 *
 * WHAT IT DOES
 * Reads the named migration files IN ORDER and executes them inside a single
 * transaction that is ALWAYS rolled back. Postgres validates DDL fully on
 * execution (column existence, types, constraint names, index predicates), so
 * a rollback-only run proves the whole set applies without leaving a byte
 * behind.
 *
 * Cumulative rather than per-file on purpose: these files are ordered by
 * filename and later ones legitimately depend on earlier ones (0003 references
 * the table created by 0002). Validating them in isolation would report a
 * false failure for a dependency that is satisfied in real application order.
 *
 * Idempotence is verified by applying the ENTIRE set a second time inside the
 * same transaction. A non-idempotent statement (a bare `create policy` without
 * `drop policy if exists`, an unguarded `add constraint`) surfaces here rather
 * than on a re-run against production.
 *
 * Usage:
 *   node scripts/dry-run-migrations.mjs 202610310001_...sql [more.sql ...]
 *
 * Exit codes: 0 = the set applied cleanly and twice, 1 = failure.
 * The database is never modified: the final ROLLBACK is unconditional.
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
    /* fall through */
  }
  return "";
}

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("usage: node scripts/dry-run-migrations.mjs <file.sql> [...]");
  process.exit(1);
}

const databaseUrl = env("DATABASE_URL");
if (!databaseUrl) {
  console.error("DATABASE_URL missing from environment and .env.local");
  process.exit(1);
}

const client = new pg.Client({
  connectionString: databaseUrl,
  // A dry run must not hang a CI job; fail fast instead.
  statement_timeout: 60_000,
  connectionTimeoutMillis: 20_000,
});

let failure = null;

try {
  await client.connect();
  console.log("[dry-run] connected; nothing will be committed\n");

  await client.query("begin");

  // Pass 1: the real application order.
  for (const rel of files) {
    const sql = readFileSync(resolve(process.cwd(), rel), "utf8");
    try {
      await client.query(sql);
      console.log(`  PASS  ${rel}`);
    } catch (err) {
      failure = { rel, pass: 1, err };
      break;
    }
  }

  // Pass 2: re-running the whole set must be a no-op, not an error.
  if (!failure) {
    console.log("\n[dry-run] re-applying the set to verify idempotence\n");
    for (const rel of files) {
      const sql = readFileSync(resolve(process.cwd(), rel), "utf8");
      try {
        await client.query(sql);
        console.log(`  PASS  ${rel}  (second run)`);
      } catch (err) {
        failure = { rel, pass: 2, err };
        break;
      }
    }
  }
} catch (err) {
  failure = { rel: "(transaction)", pass: 0, err };
} finally {
  try {
    // Unconditional: the smoke database must look untouched afterwards.
    await client.query("rollback");
  } catch {
    /* ignore */
  }
  await client.end().catch(() => {});
}

console.log("");
if (failure) {
  console.error(`  FAIL  ${failure.rel}${failure.pass === 2 ? "  (second run — not idempotent)" : ""}`);
  console.error(`        ${failure.err.message}`);
  if (failure.err.position) console.error(`        at character ${failure.err.position}`);
  if (failure.err.hint) console.error(`        hint: ${failure.err.hint}`);
  console.error("\n[dry-run] validation failed; database unchanged");
  process.exit(1);
}
console.log("[dry-run] all files validated (applied twice); database unchanged");
