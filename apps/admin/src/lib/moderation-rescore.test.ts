import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  type Result = { data?: any; error?: any };
  const state = {
    results: {} as Record<string, Result[]>,
    calls: [] as Array<{ table: string; method: string; args: any[] }>,
    update: null as any,
  };
  const dequeue = (table: string): Result => {
    const queue = state.results[table];
    return queue && queue.length ? queue.shift()! : { data: [], error: null };
  };
  function builder(table: string) {
    const q: any = {};
    for (const method of ["select", "eq", "neq", "in", "gte", "limit"]) {
      q[method] = (...args: any[]) => {
        state.calls.push({ table, method, args });
        return q;
      };
    }
    q.update = (payload: any) => {
      state.update = payload;
      state.calls.push({ table, method: "update", args: [payload] });
      return q;
    };
    q.maybeSingle = () => Promise.resolve(dequeue(table));
    q.then = (onF: any, onR: any) => Promise.resolve(dequeue(table)).then(onF, onR);
    return q;
  }
  return { state, admin: { from: (table: string) => builder(table) } };
});

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));

import type { RiskAssessment } from "@/lib/moderation-risk";
import { rescoreVideo, rescoreWrite, type RescoreSubject } from "./moderation-rescore";

const NOW = new Date("2026-11-26T10:00:00.000Z");

function subject(overrides: Partial<RescoreSubject> = {}): RescoreSubject {
  return {
    id: "6f1a2b3c-4d5e-4f60-8a9b-0c1d2e3f4a5b",
    title: "Hand-thrown mug",
    description: null,
    status: "PENDING",
    moderationDecision: null,
    creatorId: "0a1b2c3d-4e5f-4a6b-8c9d-0e1f2a3b4c5d",
    ...overrides,
  };
}

function assessment(overrides: Partial<RiskAssessment> = {}): RiskAssessment {
  return { score: 35, labels: ["contact_info"], reasons: ["Caption contains a link"], decision: "AUTO_PASS", ...overrides };
}

describe("rescoreWrite", () => {
  it("always refreshes the score, labels and reasons", () => {
    const { write } = rescoreWrite(subject({ moderationDecision: "MANUAL_APPROVED" }), assessment(), NOW);
    expect(write.riskScore).toBe(35);
    expect(write.moderationLabels).toEqual(["contact_info"]);
    expect(write.moderationReasons).toEqual(["Caption contains a link"]);
  });

  it("never overwrites a human verdict", () => {
    const { write, decisionSource } = rescoreWrite(
      subject({ moderationDecision: "MANUAL_APPROVED" }),
      assessment(),
      NOW
    );
    expect(write).not.toHaveProperty("moderationDecision");
    expect(write).not.toHaveProperty("moderatedAt");
    expect(decisionSource).toBe("existing");
  });

  it("records the decision and its timestamp on a row nobody has judged", () => {
    const { write, decisionSource } = rescoreWrite(subject(), assessment({ score: 55, decision: "AUTO_HELD" }), NOW);
    expect(write.moderationDecision).toBe("AUTO_HELD");
    expect(write.moderatedAt).toBe(NOW.toISOString());
    expect(decisionSource).toBe("automatic");
  });

  it("flags an unassessed pending duplicate, as the publish hook would", () => {
    const { write } = rescoreWrite(subject(), assessment({ score: 70, decision: "AUTO_DUPLICATE" }), NOW);
    expect(write.moderationDecision).toBe("AUTO_DUPLICATE");
    expect(write.status).toBe("FLAGGED");
  });

  // The live table is exactly this shape: rows that reached a terminal status
  // before the decision column existed. Recording the scorer's verdict on them
  // (AUTO_PASS on a video a human removed) would claim nobody ever judged it.
  it("backfills MANUAL_APPROVED on an unnamed published row instead of AUTO_*", () => {
    const { write, decisionSource } = rescoreWrite(
      subject({ status: "PUBLISHED" }),
      assessment({ score: 70, decision: "AUTO_DUPLICATE" }),
      NOW
    );
    expect(write.moderationDecision).toBe("MANUAL_APPROVED");
    expect(decisionSource).toBe("status");
    // A re-score is not a takedown: the row stays live.
    expect(write).not.toHaveProperty("status");
  });

  it("backfills MANUAL_REMOVED on an unnamed removed row", () => {
    const { write, decisionSource } = rescoreWrite(subject({ status: "REMOVED" }), assessment(), NOW);
    expect(write.moderationDecision).toBe("MANUAL_REMOVED");
    expect(decisionSource).toBe("status");
    expect(write).not.toHaveProperty("status");
    // The judgement predates the column; claiming it happened now would be false.
    expect(write).not.toHaveProperty("moderatedAt");
  });

  it("backfills MANUAL_REJECTED on an unnamed rejected row", () => {
    const { write } = rescoreWrite(subject({ status: "REJECTED" }), assessment(), NOW);
    expect(write.moderationDecision).toBe("MANUAL_REJECTED");
    expect(write).not.toHaveProperty("status");
  });

  it("does not pair FLAGGED with AUTO_PASS when the duplicate signal is gone", () => {
    const { write } = rescoreWrite(subject({ status: "FLAGGED" }), assessment({ score: 0, labels: [], reasons: [] }), NOW);
    expect(write).not.toHaveProperty("status");
    expect(write).not.toHaveProperty("moderationDecision");
  });

  it("restates AUTO_DUPLICATE on a flagged row that still matches", () => {
    const { write } = rescoreWrite(subject({ status: "FLAGGED" }), assessment({ score: 70, decision: "AUTO_DUPLICATE" }), NOW);
    expect(write.moderationDecision).toBe("AUTO_DUPLICATE");
    expect(write).not.toHaveProperty("status");
  });
});

describe("rescoreVideo", () => {
  beforeEach(() => {
    h.state.results = {};
    h.state.calls = [];
    h.state.update = null;
  });

  it("excludes the video itself from its own duplicate and history lookups", async () => {
    h.state.results["User"] = [{ data: { createdAt: "2025-01-01T00:00:00.000Z" } }];
    h.state.results["Video"] = [{ data: [] }, { data: [] }, { data: [{ id: subject().id }] }];

    await rescoreVideo(subject(), NOW);

    const selfExclusions = h.state.calls.filter((call) => call.method === "neq" && call.args[0] === "id");
    // One for the prior-removal count, one for the duplicate window. Without
    // them a re-scored row always matches itself: every video is its own
    // duplicate, and a REMOVED video counts its own removal as history.
    expect(selfExclusions).toHaveLength(2);
    expect(selfExclusions.every((call) => call.args[1] === subject().id)).toBe(true);
  });

  it("persists the assessment and returns the decision it recorded", async () => {
    h.state.results["User"] = [{ data: { createdAt: "2025-01-01T00:00:00.000Z" } }];
    h.state.results["Video"] = [{ data: [] }, { data: [] }, { data: [] }];

    // contact_info (35) + spam_phrase (20) crosses the review-first band.
    const result = await rescoreVideo(subject({ title: "whatsapp me on 98765 43210" }), NOW);

    expect(result.assessment.decision).toBe("AUTO_HELD");
    expect(h.state.update).toMatchObject({
      riskScore: result.assessment.score,
      moderationDecision: "AUTO_HELD",
      moderatedAt: NOW.toISOString(),
    });
    expect(result.decisionSource).toBe("automatic");
    expect(result.decisionPreserved).toBe(false);
  });

  it("leaves a judged row's verdict out of the update entirely", async () => {
    h.state.results["User"] = [{ data: { createdAt: "2025-01-01T00:00:00.000Z" } }];
    h.state.results["Video"] = [{ data: [] }, { data: [] }, { data: [] }];

    const result = await rescoreVideo(subject({ moderationDecision: "MANUAL_APPROVED" }), NOW);

    expect(h.state.update).not.toHaveProperty("moderationDecision");
    expect(h.state.update).not.toHaveProperty("moderatedAt");
    expect(h.state.update.riskScore).toBe(result.assessment.score);
    expect(result.decisionSource).toBe("existing");
    expect(result.decisionPreserved).toBe(true);
  });

  it("persists the verdict a removed row's status implies, without moving it", async () => {
    h.state.results["User"] = [{ data: { createdAt: "2025-01-01T00:00:00.000Z" } }];
    h.state.results["Video"] = [{ data: [] }, { data: [] }, { data: [] }];

    const result = await rescoreVideo(subject({ status: "REMOVED" }), NOW);

    expect(h.state.update.moderationDecision).toBe("MANUAL_REMOVED");
    expect(h.state.update).not.toHaveProperty("status");
    expect(h.state.update).not.toHaveProperty("moderatedAt");
    expect(result.decisionSource).toBe("status");
    expect(result.decisionPreserved).toBe(false);
  });
});
