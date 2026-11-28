import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const state = {
    user: null as unknown,
    videos: [] as Array<Array<Record<string, unknown>>>,
    updates: [] as Array<{ table: string; payload: Record<string, unknown> }>,
    updateError: null as unknown,
  };

  function builder(table: string) {
    let isUpdate = false;
    const q: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in", "gte", "neq", "limit"]) {
      q[method] = () => q;
    }
    q.update = (payload: Record<string, unknown>) => {
      state.updates.push({ table, payload });
      isUpdate = true;
      return q;
    };
    q.maybeSingle = async () => ({ data: state.user, error: null });
    q.then = (onF: (value: unknown) => unknown, onR?: (reason: unknown) => unknown) => {
      let result: unknown;
      if (isUpdate) {
        result = { data: null, error: state.updateError };
      } else if (table === "Video") {
        result = { data: state.videos.shift() ?? [], error: null };
      } else {
        result = { data: null, error: null };
      }
      return Promise.resolve(result).then(onF, onR);
    };
    return q;
  }

  return {
    state,
    admin: { from: (table: string) => builder(table) },
  };
});

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));

import { applyInitialRiskAssessment } from "./moderation-risk-apply";

const CLEAN_INPUT = {
  videoId: "video-1",
  creatorId: "creator-1",
  title: "A perfectly ordinary review of a lamp",
  hashtags: ["review"],
};

beforeEach(() => {
  h.state.user = { createdAt: new Date(Date.now() - 400 * 24 * 60 * 60 * 1000).toISOString() };
  h.state.videos = [[], []];
  h.state.updates = [];
  h.state.updateError = null;
});

describe("applyInitialRiskAssessment", () => {
  it("writes only the moderation columns", async () => {
    await applyInitialRiskAssessment(CLEAN_INPUT);

    expect(h.state.updates).toHaveLength(1);
    const { table, payload } = h.state.updates[0];
    expect(table).toBe("Video");
    expect(Object.keys(payload).sort()).toEqual(
      ["moderatedAt", "moderationDecision", "moderationLabels", "moderationReasons", "riskScore"].sort(),
    );
    expect(payload).not.toHaveProperty("autoPublishedAt");
    expect(payload).not.toHaveProperty("assetFingerprint");
    expect(payload).not.toHaveProperty("status");
  });

  it("flags a duplicate in the same write", async () => {
    h.state.videos = [[], [{ id: "other-video" }]];

    const assessment = await applyInitialRiskAssessment(CLEAN_INPUT);

    expect(assessment.decision).toBe("AUTO_DUPLICATE");
    expect(h.state.updates[0].payload.status).toBe("FLAGGED");
    expect(h.state.updates[0].payload.moderationDecision).toBe("AUTO_DUPLICATE");
  });

  it("surfaces a write failure instead of returning a score that was not stored", async () => {
    h.state.updateError = { message: "boom" };

    await expect(applyInitialRiskAssessment(CLEAN_INPUT)).rejects.toEqual({ message: "boom" });
  });
});
