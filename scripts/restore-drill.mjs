#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";

/**
 * Restore-drill evidence builder.
 *
 * A backup is only proven restorable when the row counts agree AND a sampled
 * record actually round-trips. Anything unverified fails closed so a drill can
 * never report success on a snapshot nobody restored.
 */
export function buildDrillEvidence({ sourceCount, restoredCount, sampleMatches }) {
  const countsMatch =
    Number.isInteger(sourceCount) && sourceCount > 0 && sourceCount === restoredCount;
  return {
    passed: countsMatch && sampleMatches === true,
    sourceCount,
    restoredCount,
    sampleMatches: sampleMatches === true,
  };
}

function quoteIdentifier(name) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
    throw new Error(`unsafe SQL identifier: ${name}`);
  }
  return name;
}

/**
 * Rewrite INSERT targets so the dump lands in the throwaway schema instead of
 * `public`. Only INSERT is redirected: a drill must never replay DDL, GRANTs or
 * `COPY ... FROM stdin` against the drill database.
 */
export function prepareBackupSql(backup, schema = "restore_drill") {
  const safeSchema = quoteIdentifier(schema);
  const tableName = '(?:[A-Za-z_][A-Za-z0-9_]*|"[^"]+")';
  const insertTarget = new RegExp(
    `\\binsert\\s+into\\s+(?:public\\s*\\.\\s*)?(?!${tableName}\\s*\\.)` +
      `([A-Za-z_][A-Za-z0-9_]*|"[^"]+")`,
    "gi",
  );
  return backup.replace(
    insertTarget,
    (_match, table) => `insert into "${safeSchema}".${table}`,
  );
}

/**
 * `pg_dump` defaults to `COPY ... FROM stdin`, which the node driver cannot
 * stream through `query()`. Refuse it loudly instead of silently restoring
 * nothing and reporting a pass.
 */
export function assertInsertOnlyBackup(backup) {
  if (/^\s*copy\s+.+\s+from\s+stdin/im.test(backup)) {
    throw new Error(
      "backup uses COPY ... FROM stdin; re-export with `pg_dump --data-only --inserts`",
    );
  }
  const statements = backup
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter((statement) => statement && !statement.startsWith("--"));
  const nonInsert = statements.find(
    (statement) => !/^(?:insert\s+into|set\s|begin|commit|select\s+pg_catalog\.setval)/i.test(statement),
  );
  if (nonInsert) {
    throw new Error(
      `backup contains a non-INSERT statement (${nonInsert.slice(0, 60)}...); use \`pg_dump --data-only --inserts\``,
    );
  }
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--source") args.source = argv[++i];
    if (argv[i] === "--tables") args.tables = argv[++i];
    if (argv[i] === "--output") args.output = argv[++i];
  }
  return args;
}

export async function runRestoreDrill({ pg, databaseUrl, source, tables, output }) {
  if (!databaseUrl) throw new Error("DATABASE_URL or SUPABASE_DB_URL is required");
  if (!source) throw new Error("--source <backup-file.sql> is required");
  if (!tables) throw new Error("--tables <table1,table2> is required");
  const backup = await readFile(source, "utf8");
  if (!backup.trim()) throw new Error("source backup is empty");
  assertInsertOnlyBackup(backup);
  const tableNames = tables
    .split(",")
    .map((table) => table.trim())
    .filter(Boolean);
  if (tableNames.length === 0) throw new Error("--tables <table1,table2> is required");
  for (const table of tableNames) quoteIdentifier(table);

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query("begin");
    const schema = `restore_drill_${Date.now()}`;
    quoteIdentifier(schema);
    await client.query(`create schema "${schema}"`);
    for (const table of tableNames) {
      await client.query(
        `create table "${schema}"."${table}" (like public."${table}" including all)`,
      );
    }
    await client.query(`set local search_path to "${schema}", public`);
    await client.query(prepareBackupSql(backup, schema));

    const results = [];
    for (const table of tableNames) {
      const sourceResult = await client.query(
        `select count(*)::int as count from public."${table}"`,
      );
      const restoredResult = await client.query(
        `select count(*)::int as count from "${schema}"."${table}"`,
      );
      const sourceCount = sourceResult.rows[0].count;
      const restoredCount = restoredResult.rows[0].count;
      const sampleResult = await client.query(
        `select (select count(*) from (table public."${table}" except table "${schema}"."${table}") s)::int as mismatches`,
      );
      const evidence = buildDrillEvidence({
        sourceCount,
        restoredCount,
        sampleMatches: sampleResult.rows[0].mismatches === 0,
      });
      if (!evidence.passed) {
        await client.query("rollback");
        return { ok: false, evidence: { table, ...evidence } };
      }
      results.push({ table, ...evidence });
    }
    await client.query("rollback");
    const evidence = { passed: true, verifiedAt: new Date().toISOString(), results };
    await writeFile(output, `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
    return { ok: true, evidence };
  } catch (error) {
    try {
      await client.query("rollback");
    } catch {
      // rollback is best effort after a failed restore
    }
    throw error;
  } finally {
    await client.end();
  }
}

function isCliInvocation() {
  if (!process.argv[1]) return false;
  const invoked = process.argv[1].replace(/\\/g, "/").split("/").pop();
  return invoked === "restore-drill.mjs";
}

if (isCliInvocation()) {
  const args = parseArgs(process.argv.slice(2));
  let pg;
  try {
    ({ default: pg } = await import("pg"));
  } catch {
    console.error("restore-drill: install pg (npm i --no-save pg) before running a real drill");
    process.exit(1);
  }
  try {
    const result = await runRestoreDrill({
      pg,
      databaseUrl: process.env.DATABASE_URL || process.env.SUPABASE_DB_URL,
      source: args.source,
      tables: args.tables,
      output: args.output || "docs/ops/restore-drill-evidence.json",
    });
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exit(1);
  } catch (error) {
    console.error(`restore-drill: ${error.message}`);
    process.exit(1);
  }
}
