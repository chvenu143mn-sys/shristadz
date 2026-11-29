import { describe, expect, it } from "vitest";
import { inspectWorkflow } from "../../scripts/verify-workflows.mjs";

/**
 * Workflow parse guard (2026-11 warmer regression).
 *
 * GitHub does not report a malformed workflow as a YAML error. It registers
 * ZERO triggers instead: `workflow_dispatch` answers 422, scheduled runs are
 * created with no jobs, and pushes start nothing. The warmer was dead for
 * weeks for exactly that reason — an `Authorization: Bearer …` step written as
 * an unquoted plain scalar (a colon-space is illegal inside one).
 *
 * These cases pin the failure modes the gate must catch, plus the shapes it
 * must NOT reject (a reusable `uses:` job, a string/list `on:`).
 */

const VALID = `name: CI
on:
  push:
    branches: [main]
  workflow_dispatch:
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: npm test
`;

describe("workflow parse gate", () => {
  it("accepts a well-formed workflow", () => {
    expect(inspectWorkflow(VALID, "ci.yml")).toEqual([]);
  });

  it("rejects the 2026-11 regression: colon-space inside an unquoted scalar", () => {
    const broken = `name: warmer
on:
  schedule:
    - cron: "*/5 * * * *"
jobs:
  warm:
    runs-on: ubuntu-latest
    steps:
      - name: ping
        run: curl -H Authorization: Bearer \${{ secrets.CRON_SECRET }} https://x/api/warm-status
`;
    const problems = inspectWorkflow(broken, "warmer.yml");
    expect(problems.join("\n")).toMatch(/YAML does not parse/);
    expect(problems.join("\n")).toContain("warmer.yml:");
  });

  it("accepts the block-scalar form that fixed it", () => {
    const fixed = `name: warmer
on:
  schedule:
    - cron: "*/5 * * * *"
jobs:
  warm:
    runs-on: ubuntu-latest
    steps:
      - name: ping
        run: |
          curl -H "Authorization: Bearer \${{ secrets.CRON_SECRET }}" https://x/api/warm-status
`;
    expect(inspectWorkflow(fixed, "warmer.yml")).toEqual([]);
  });

  it("accepts a job that reuses another workflow", () => {
    const reusable = `on: push
jobs:
  call:
    uses: owner/repo/.github/workflows/reusable.yml@main
`;
    expect(inspectWorkflow(reusable, "reuse.yml")).toEqual([]);
  });

  it("rejects an empty steps list", () => {
    const problems = inspectWorkflow(`on: push\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps: []\n`, "x.yml");
    expect(problems.join("\n")).toMatch(/job `a` has no `steps:`/);
  });

  it("rejects a job with no runs-on", () => {
    const problems = inspectWorkflow(`on: push\njobs:\n  a:\n    steps:\n      - run: echo hi\n`, "x.yml");
    expect(problems.join("\n")).toMatch(/job `a` has no `runs-on:`/);
  });

  it("rejects a step with neither uses nor run", () => {
    const problems = inspectWorkflow(`on: push\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - name: nothing\n`, "x.yml");
    expect(problems.join("\n")).toMatch(/neither `uses:` nor `run:`/);
  });

  it("rejects a missing trigger key", () => {
    const problems = inspectWorkflow(`jobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo hi\n`, "x.yml");
    expect(problems.join("\n")).toMatch(/no top-level `on:` key/);
  });

  it("rejects an empty trigger mapping", () => {
    const problems = inspectWorkflow(`on: {}\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo hi\n`, "x.yml");
    expect(problems.join("\n")).toMatch(/no trigger is registered/);
  });

  it("rejects a schedule cron that is not 5 fields", () => {
    const problems = inspectWorkflow(
      `on:\n  schedule:\n    - cron: "*/5 * * *"\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo hi\n`,
      "x.yml"
    );
    expect(problems.join("\n")).toMatch(/not a 5-field cron expression/);
  });

  it("rejects an empty jobs mapping", () => {
    const problems = inspectWorkflow(`on: push\njobs: {}\n`, "x.yml");
    expect(problems.join("\n")).toMatch(/`jobs:` is empty/);
  });
});
