import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildDrillEvidence, prepareBackupSql, runRestoreDrill } from "../../scripts/restore-drill.mjs";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function fixture(sampleMismatch = false) {
  const dir = await mkdtemp(join(tmpdir(), "restore-drill-"));
  tempDirs.push(dir);
  const source = join(dir, "backup.sql");
  const output = join(dir, "evidence.json");
  await writeFile(source, "insert into public.\"User\" (id) values ('seed');\n", "utf8");
  return { source, output };
}

function fakePg(sampleMismatch = false) {
  const calls: string[] = [];
  class FakeClient {
    async connect() {}
    async query(sql: string) {
      calls.push(sql);
      if (sql.startsWith("select count(*)")) return { rows: [{ count: 1 }] };
      if (sql.includes("mismatches")) return { rows: [{ mismatches: sampleMismatch ? 1 : 0 }] };
      return { rows: [] };
    }
    async end() {}
  }
  return { Client: FakeClient, calls };
}

describe("restore drill evidence", () => {
  it("fails closed without verified rows", () => {
    const evidence = buildDrillEvidence({ sourceCount: 10, restoredCount: 0, sampleMatches: false });
    expect(evidence.passed).toBe(false);
  });

  it("passes only when counts and sample match", () => {
    const evidence = buildDrillEvidence({ sourceCount: 10, restoredCount: 10, sampleMatches: true });
    expect(evidence.passed).toBe(true);
  });
});

describe("prepareBackupSql", () => {
  it("qualifies unqualified table names with the temporary schema", () => {
    expect(prepareBackupSql('insert into "User" (id) values (\'seed\');\n', "restore_drill_test")).toContain(
      'insert into "restore_drill_test"."User"',
    );
  });

  it("redirects public-qualified inserts into the temporary schema", () => {
    expect(prepareBackupSql('insert into public."User" (id) values (\'seed\');\n', "restore_drill_test")).toContain(
      'insert into "restore_drill_test"."User"',
    );
  });

  it("preserves inserts targeting other schemas", () => {
    const sql = 'insert into auth."User" (id) values (\'seed\');\n';
    expect(prepareBackupSql(sql, "restore_drill_test")).toBe(sql);
  });
});

describe("runRestoreDrill", () => {
  it("refuses to run without a database url, backup or table list", async () => {
    const { source } = await fixture();
    await expect(
      runRestoreDrill({ pg: fakePg(), databaseUrl: "", source, tables: "User", output: "x.json" }),
    ).rejects.toThrow("DATABASE_URL");
    await expect(
      runRestoreDrill({ pg: fakePg(), databaseUrl: "postgres://x", source: "", tables: "User", output: "x.json" }),
    ).rejects.toThrow("--source");
    await expect(
      runRestoreDrill({ pg: fakePg(), databaseUrl: "postgres://x", source, tables: "", output: "x.json" }),
    ).rejects.toThrow("--tables");
  });

  it("writes evidence only after a verified restore inside a temporary schema", async () => {
    const { source, output } = await fixture();
    const pg = fakePg();
    const result = await runRestoreDrill({
      pg,
      databaseUrl: "postgres://x",
      source,
      tables: "User",
      output,
    });
    expect(result.ok).toBe(true);
    expect(pg.calls.some((sql) => sql.startsWith('create schema "restore_drill_'))).toBe(true);
    expect(pg.calls.some((sql) => sql.toLowerCase() === "rollback")).toBe(true);
    const saved = JSON.parse(await readFile(output, "utf8"));
    expect(saved.passed).toBe(true);
    expect(saved.results[0].table).toBe("User");
  });

  it("does not write evidence when the restored sample differs", async () => {
    const { source, output } = await fixture(true);
    const pg = fakePg(true);
    const result = await runRestoreDrill({
      pg,
      databaseUrl: "postgres://x",
      source,
      tables: "User",
      output,
    });
    expect(result.ok).toBe(false);
    await expect(readFile(output, "utf8")).rejects.toThrow();
  });
});
