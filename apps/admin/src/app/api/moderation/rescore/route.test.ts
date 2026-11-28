import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const state = {
    video: null as any,
    rescore: null as any,
    calls: [] as Array<{ table: string; method: string; args: any[] }>,
    rpcs: [] as Array<{ fn: string; args: any }>,
    audits: [] as any[],
  };
  function builder(table: string) {
    const q: any = {};
    for (const method of ["select", "eq"]) {
      q[method] = (...args: any[]) => {
        state.calls.push({ table, method, args });
        return q;
      };
    }
    q.maybeSingle = async () => ({ data: state.video, error: null });
    return q;
  }
  return {
    state,
    admin: {
      from: (table: string) => builder(table),
      rpc: async (fn: string, args: any) => {
        state.rpcs.push({ fn, args });
        return { data: null, error: null };
      },
    },
    rescoreVideo: vi.fn(async () => state.rescore),
    logAdminAction: vi.fn(async (input: any) => {
      state.audits.push(input);
    }),
  };
});

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({ user: { id: "admin-1" } })),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));
vi.mock("@/lib/audit", () => ({ logAdminAction: h.logAdminAction }));
vi.mock("@/lib/moderation-rescore", () => ({ rescoreVideo: h.rescoreVideo }));

import { POST } from "./route";

const ID = "6f1a2b3c-4d5e-4f60-8a9b-0c1d2e3f4a5b";

function post(body: unknown): Promise<Response> {
  return POST(
    new Request("http://localhost/api/moderation/rescore", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }) as any
  ) as Promise<Response>;
}

function videoRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ID,
    title: "Hand-thrown mug",
    description: null,
    status: "PENDING",
    riskScore: 0,
    moderationDecision: null,
    creatorId: "0a1b2c3d-4e5f-4a6b-8c9d-0e1f2a3b4c5d",
    ...overrides,
  };
}

beforeEach(() => {
  h.state.video = videoRow();
  h.state.rescore = {
    assessment: { score: 35, labels: ["contact_info"], reasons: ["Caption contains a link"], decision: "AUTO_PASS" },
    write: {
      riskScore: 35,
      moderationLabels: ["contact_info"],
      moderationReasons: ["Caption contains a link"],
      moderationDecision: "AUTO_PASS",
      moderatedAt: "2026-11-26T10:00:00.000Z",
    },
    decisionPreserved: false,
    decisionSource: "automatic",
  };
  h.state.calls = [];
  h.state.rpcs = [];
  h.state.audits = [];
  h.rescoreVideo.mockClear();
  h.logAdminAction.mockClear();
});

describe("POST /api/moderation/rescore", () => {
  it("rejects an id that is not a uuid without touching the database", async () => {
    const res = await post({ id: "../videos" });
    expect(res.status).toBe(400);
    expect(h.state.calls).toEqual([]);
    expect(h.rescoreVideo).not.toHaveBeenCalled();
  });

  it("answers 404 for a video that does not exist", async () => {
    h.state.video = null;
    const res = await post({ id: ID });
    expect(res.status).toBe(404);
    expect(h.rescoreVideo).not.toHaveBeenCalled();
    expect(h.logAdminAction).not.toHaveBeenCalled();
  });

  it("scores the stored row and returns the columns it wrote", async () => {
    const res = await post({ id: ID });
    expect(res.status).toBe(200);
    expect(h.rescoreVideo).toHaveBeenCalledWith(
      expect.objectContaining({ id: ID, title: "Hand-thrown mug", status: "PENDING", moderationDecision: null })
    );

    const body = await res.json();
    expect(body).toMatchObject({
      ok: true,
      riskScore: 35,
      moderationLabels: ["contact_info"],
      moderationReasons: ["Caption contains a link"],
      moderationDecision: "AUTO_PASS",
      status: "PENDING",
      decisionPreserved: false,
      decisionSource: "automatic",
    });
  });

  it("audits the score change with the verdict that was there before", async () => {
    h.state.video = videoRow({ riskScore: 0, moderationDecision: "MANUAL_APPROVED" });
    h.state.rescore = {
      ...h.state.rescore,
      write: { riskScore: 35, moderationLabels: ["contact_info"], moderationReasons: ["Caption contains a link"] },
      decisionPreserved: true,
      decisionSource: "existing",
    };

    await post({ id: ID });

    expect(h.state.audits).toHaveLength(1);
    expect(h.state.audits[0]).toMatchObject({
      action: "video.risk.rescore",
      resourceType: "Video",
      resourceId: ID,
      adminId: "admin-1",
      before: { riskScore: 0, moderationDecision: "MANUAL_APPROVED", status: "PENDING" },
      after: { riskScore: 35, moderationDecision: "MANUAL_APPROVED", decisionPreserved: true, decisionSource: "existing" },
    });
  });

  it("reports the decision as preserved so the panel can say so", async () => {
    h.state.video = videoRow({ moderationDecision: "MANUAL_REJECTED", status: "REJECTED" });
    h.state.rescore = {
      ...h.state.rescore,
      write: { riskScore: 0, moderationLabels: [], moderationReasons: [] },
      decisionPreserved: true,
      decisionSource: "existing",
    };

    const body = await (await post({ id: ID })).json();
    expect(body.moderationDecision).toBe("MANUAL_REJECTED");
    expect(body.status).toBe("REJECTED");
    expect(body.decisionPreserved).toBe(true);
    expect(body.decisionSource).toBe("existing");
  });

  it("surfaces a backfilled verdict on a row that predates the decision column", async () => {
    // The live shape: REMOVED, no recorded decision.
    h.state.video = videoRow({ status: "REMOVED", moderationDecision: null });
    h.state.rescore = {
      assessment: { score: 0, labels: [], reasons: [], decision: "AUTO_PASS" },
      write: { riskScore: 0, moderationLabels: [], moderationReasons: [], moderationDecision: "MANUAL_REMOVED" },
      decisionPreserved: false,
      decisionSource: "status",
    };

    const body = await (await post({ id: ID })).json();
    expect(body.moderationDecision).toBe("MANUAL_REMOVED");
    expect(body.status).toBe("REMOVED");
    expect(body.decisionSource).toBe("status");
  });

  it("never touches the creator-trust ledger: a re-score is not a new verdict", async () => {
    // Re-scoring the same stored row must not re-write the verdict, mint a
    // strike or move a trust counter, or one click would farm approvals.
    await post({ id: ID });
    expect(h.state.rpcs).toEqual([]);
    expect(h.state.audits.map((a) => a.action)).toEqual(["video.risk.rescore"]);
  });
});
