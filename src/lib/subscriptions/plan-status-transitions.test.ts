import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * plan_status_next() is the gate apply_plan_event() enforces. It drifted from
 * docs/billing/STATE_MACHINE.md: the doc promised PAST_DUE -> REFUNDED and
 * CHARGEBACK -> ACTIVE, the SQL had neither, and apply_plan_event() RAISES on
 * an unlisted transition  -  which the webhook surfaces as a 500, so Razorpay
 * retried forever and the event never settled.
 *
 * This test makes the doc the contract and fails if the SQL stops honouring it.
 */

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");
const STATE_MACHINE_DOC = join(process.cwd(), "docs", "billing", "STATE_MACHINE.md");

/** The LAST definition wins  -  migrations are applied in filename order. */
function latestPlanStatusNextSql(): string {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  let latest = "";
  for (const f of files) {
    const sql = readFileSync(join(MIGRATIONS_DIR, f), "utf8");
    if (/create or replace function public\.plan_status_next/i.test(sql)) latest = sql;
  }
  expect(latest, "no migration defines public.plan_status_next()").not.toBe("");
  return latest;
}

/** { PAST_DUE: ["ACTIVE", ...] } parsed from the live SQL definition. */
function sqlTransitions(): Record<string, string[]> {
  const sql = latestPlanStatusNextSql();
  const out: Record<string, string[]> = {};
  const re = /when\s+'([A-Z_]+)'\s+then\s+array\[([^\]]*)\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sql)) !== null) {
    out[m[1]] = (m[2].match(/'([A-Z_]+)'/g) ?? []).map((s) => s.replace(/'/g, ""));
  }
  return out;
}

/** Edges declared in the "Valid Transitions" block of the state machine doc. */
function documentedEdges(): [string, string][] {
  const doc = readFileSync(STATE_MACHINE_DOC, "utf8");
  const block = doc.split("### Valid Transitions")[1]?.split("```")[1] ?? "";
  const edges: [string, string][] = [];
  const re = /^\s*([A-Z_]+)\s+→\s+([A-Z_]+)\s+\(/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) edges.push([m[1], m[2]]);
  return edges;
}

const SQL = sqlTransitions();
const DOC = documentedEdges();

describe("apply_plan_event declares v_next_status as an array (F13)", () => {
  // 2026-09-28-0001 fixed `v_next_status text` -> `text[]`. 202609300001
  // (annual_renewal_bug_fix) was authored from an OLDER copy of the function
  // and silently re-introduced the scalar declaration. plpgsql then I/O-
  // stringifies plan_status_next()'s array and EVERY status change raises
  // "42809 op ANY/ALL (array) requires array on right side"  -  so no
  // subscription could activate for 14 days while the webhook blamed "no user".
  function latestApplyPlanEventSql(): string {
    const files = readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    let latest = "";
    for (const f of files) {
      const sql = readFileSync(join(MIGRATIONS_DIR, f), "utf8");
      if (/create or replace function public\.apply_plan_event/i.test(sql)) latest = sql;
    }
    expect(latest, "no migration defines public.apply_plan_event()").not.toBe("");
    return latest;
  }

  it("uses text[] so plan_status_next()'s array is not stringified", () => {
    const src = latestApplyPlanEventSql();
    expect(src).toContain("v_next_status text[]");
    expect(src).not.toMatch(/v_next_status\s+text\s*;/);
  });

  it("still guards the transition against the allowlist", () => {
    expect(latestApplyPlanEventSql()).toContain("plan_status_next");
  });
});

describe("plan_status_next honours the documented state machine", () => {
  it("parses the expected transition table", () => {
    expect(Object.keys(SQL).sort()).toEqual([
      "ACTIVE",
      "CANCELLED",
      "CHARGEBACK",
      "EXPIRED",
      "NONE",
      "PAST_DUE",
      "REFUNDED",
    ]);
    expect(DOC.length).toBeGreaterThanOrEqual(16);
  });

  it.each(DOC)("allows the documented %s -> %s", (from, to) => {
    expect(SQL[from] ?? []).toContain(to);
  });
});

describe("operational edges the doc omits but billing produces", () => {
  // An annual plan runs to completion (subscription.completed -> EXPIRED) and
  // can then be refunded inside the refund window. Without this edge the
  // refund webhook 500s and the customer keeps a status nobody can explain.
  it("allows EXPIRED -> REFUNDED", () => {
    expect(SQL.EXPIRED).toContain("REFUNDED");
  });

  // A chargeback is set by an admin review, not the webhook. Once the dispute
  // is resolved the customer legitimately pays again.
  it("allows CHARGEBACK -> ACTIVE", () => {
    expect(SQL.CHARGEBACK).toContain("ACTIVE");
  });

  // A first-ever charge can fail outright; dunning then halts the subscription.
  it("allows NONE -> PAST_DUE", () => {
    expect(SQL.NONE).toContain("PAST_DUE");
  });
});