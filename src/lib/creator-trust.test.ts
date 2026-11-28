import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  AUTO_PUBLISH_APPROVALS,
  HOLD_DAYS,
  STRIKE_WINDOW_DAYS,
  STRIKES_BEFORE_HOLD,
  TRUST_COPY,
} from "./creator-trust";

const MIGRATION = readFileSync(
  join(process.cwd(), "supabase", "migrations", "202611270001_creator_trust_ledger.sql"),
  "utf8",
).replace(/\s+/g, " ");

describe("creator trust thresholds", () => {
  it("pins the four constants", () => {
    expect(AUTO_PUBLISH_APPROVALS).toBe(10);
    expect(STRIKE_WINDOW_DAYS).toBe(90);
    expect(STRIKES_BEFORE_HOLD).toBe(3);
    expect(HOLD_DAYS).toBe(90);
  });

  it("mirrors them in the SQL ledger", () => {
    expect(MIGRATION).toContain(") >= 10");
    expect(MIGRATION).toContain("now() - interval '90 days'");
    expect(MIGRATION).toContain("v_live >= 3");
    expect(MIGRATION).toContain("now() + interval '90 days'");
  });
});

describe("TRUST_COPY", () => {
  it("names the approval threshold in the progress line", () => {
    expect(TRUST_COPY.progress(4)).toBe(
      `4 of ${AUTO_PUBLISH_APPROVALS} consecutive approvals since your last strike.`,
    );
  });

  it("names the window in the decay line", () => {
    expect(TRUST_COPY.decay).toContain(`${STRIKE_WINDOW_DAYS} days`);
  });
});
