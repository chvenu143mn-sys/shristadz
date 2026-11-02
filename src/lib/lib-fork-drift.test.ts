import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * DEBT-003 drift guard, wired into CI through `npm test`.
 *
 * The rule itself lives in `scripts/verify-lib-fork.mjs` so the same check runs
 * from the pre-commit hook and from this test  -  one implementation, two entry
 * points. This test shells out rather than importing it so the script stays
 * plain, dependency-free Node ESM with no type declarations to maintain.
 *
 * Without this, a module that exists in both `src/lib/` and
 * `apps/admin/src/lib/` can silently diverge again  -  which is exactly how the
 * repo ended up with three different `x-forwarded-for` trust orders, each
 * needing its own security fix.
 */
// Resolved from the vitest root (repo root), not import.meta.url  -  Vite rewrites
// import.meta to an http URL, which node:url cannot turn into a file path.
const SCRIPT = resolve(process.cwd(), "scripts", "verify-lib-fork.mjs");

function runGate(): { status: number; output: string } {
  try {
    const output = execFileSync(process.execPath, [SCRIPT], { encoding: "utf8", stdio: "pipe" });
    return { status: 0, output };
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    return { status: e.status ?? 1, output: `${e.stdout ?? ""}${e.stderr ?? ""}` };
  }
}

describe("src/lib and apps/admin/src/lib must not drift (DEBT-003)", () => {
  it("passes the verify-lib-fork gate", () => {
    const { status, output } = runGate();
    expect(output).toBeTruthy();
    expect(status, `\n${output}`).toBe(0);
  });

  it("actually inspects modules  -  the gate is not vacuous", () => {
    const { output } = runGate();
    const match = output.match(/(\d+) module\(s\) present in both lib trees/);
    expect(match, output).not.toBeNull();
    expect(Number(match![1])).toBeGreaterThanOrEqual(15);
  });
});