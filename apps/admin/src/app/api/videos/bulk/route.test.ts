import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

const h = vi.hoisted(() => {
  const state = {
    queries: [] as Array<{ table: string; updated?: unknown; inIds?: string[] }>,
    results: {} as Record<string, Array<{ data?: any; error?: any }>>,
  };
  const dequeue = (table: string) => {
    const queue = state.results[table];
    return queue && queue.length ? queue.shift()! : { data: [], error: null };
  };
  function builder(table: string) {
    const record = { table, updated: undefined as unknown, inIds: undefined as string[] | undefined };
    state.queries.push(record);
    const q: any = {};
    for (const m of ["select", "update", "eq", "in", "order", "range"]) {
      q[m] = (...args: any[]) => {
        if (m === "update") record.updated = args[0];
        if (m === "in" && args[0] === "id") record.inIds = args[1];
        return q;
      };
    }
    q.maybeSingle = async () => dequeue(table);
    q.single = async () => dequeue(table);
    q.then = (onF: any, onR: any) => Promise.resolve(dequeue(table)).then(onF, onR);
    return q;
  }
  return { state, admin: { from: (table: string) => builder(table) } };
});

const readiness = vi.hoisted(() => ({
  byUrl: {} as Record<string, { ready: boolean; reason?: string }>,
  fallback: { ready: true, reason: undefined as string | undefined },
}));

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({ user: { id: "admin-1" } })),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));
vi.mock("@/lib/audit", () => ({ logAdminAction: vi.fn(async () => undefined) }));
vi.mock("@/lib/notify", () => ({
  notifyUsers: vi.fn(async () => undefined),
  notifyUser: vi.fn(async () => undefined),
  videoStatusAlert: vi.fn(() => null),
}));
vi.mock("@/lib/bunny-readiness", () => ({
  bunnyPlaybackReady: vi.fn(async (url: string | null) => {
    if (url && readiness.byUrl[url]) return readiness.byUrl[url];
    return { ...readiness.fallback };
  }),
}));

import { PATCH } from "./route";
import { logAdminAction } from "@/lib/audit";

function patchReq(body: unknown): NextRequest {
  return new Request("http://localhost/api/admin/videos/bulk", {
    method: "PATCH",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  }) as NextRequest;
}

const VIDEO = (id: string, status: string, videoUrl: string | null = null) => ({
  id,
  status,
  creatorId: null,
  title: `Video ${id}`,
  videoUrl,
});

describe("PATCH /api/videos/bulk — per-item outcomes", () => {
  beforeEach(() => {
    h.state.queries.length = 0;
    h.state.results = {};
    readiness.byUrl = {};
    readiness.fallback = { ready: true, reason: undefined };
    vi.mocked(logAdminAction).mockClear();
  });

  it("updates the movable ids and reports the unmovable ones instead of failing the batch", async () => {
    h.state.results["Video"] = [
      { data: [VIDEO("a", "PENDING"), VIDEO("b", "PUBLISHED")], error: null },
      { data: [{ id: "a" }], error: null },
    ];

    const res = await PATCH(patchReq({ ids: ["a", "b"], status: "PUBLISHED" }));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body).toMatchObject({ ok: true, count: 1, updated: ["a"] });
    expect(body.skipped).toEqual([
      { id: "b", reason: "Cannot move from PUBLISHED to PUBLISHED" },
    ]);

    const update = h.state.queries.find((q) => q.updated !== undefined);
    expect(update!.inIds).toEqual(["a"]);
  });

  it("writes one audit row per moved video so the per-video trail is not empty", async () => {
    h.state.results["Video"] = [
      { data: [VIDEO("a", "PENDING"), VIDEO("b", "FLAGGED")], error: null },
      { data: [{ id: "a" }, { id: "b" }], error: null },
    ];

    const res = await PATCH(patchReq({ ids: ["a", "b"], status: "REMOVED", reason: "  Spam  " }));
    expect(res.status).toBe(200);

    const calls = vi.mocked(logAdminAction).mock.calls.map(([input]) => input);
    expect(calls).toHaveLength(2);
    expect(calls.map((call) => call.resourceId).sort()).toEqual(["a", "b"]);

    for (const call of calls) {
      expect(call).toMatchObject({
        action: "video.bulk_status_update",
        resourceType: "Video",
        adminId: "admin-1",
      });
      expect(call.before).toEqual({ status: expect.any(String) });
      expect(call.after).toMatchObject({
        status: "REMOVED",
        decision: "MANUAL_REMOVED",
        reason: "Spam",
        bulk: true,
      });
    }

    // Rows from one click must be groupable after the fact.
    const batchIds = new Set(calls.map((call) => (call.after as { batchId: string }).batchId));
    expect(batchIds.size).toBe(1);

    // No joined-id row: `resource_id = ids.join(",")` is what hid bulk actions
    // from /videos/[id].
    expect(calls.some((call) => call.resourceId?.includes(","))).toBe(false);
  });

  it("skips ids that no longer exist rather than reporting a green success", async () => {
    h.state.results["Video"] = [
      { data: [VIDEO("a", "PENDING")], error: null },
      { data: [{ id: "a" }], error: null },
    ];

    const res = await PATCH(patchReq({ ids: ["a", "gone"], status: "PUBLISHED" }));
    const body = await res.json();

    expect(body.updated).toEqual(["a"]);
    expect(body.skipped).toContainEqual({ id: "gone", reason: "Video not found" });
  });

  it("skips an unencoded video but still publishes the ready ones", async () => {
    h.state.results["Video"] = [
      {
        data: [VIDEO("a", "PENDING", "https://vz-x.b-cdn.net/a/playlist.m3u8"), VIDEO("b", "PENDING", "https://vz-x.b-cdn.net/b/playlist.m3u8")],
        error: null,
      },
      { data: [{ id: "a" }], error: null },
    ];
    readiness.byUrl = {
      "https://vz-x.b-cdn.net/b/playlist.m3u8": { ready: false, reason: "Bunny encoding not finished (status 0)" },
    };

    const res = await PATCH(patchReq({ ids: ["a", "b"], status: "PUBLISHED" }));
    const body = await res.json();

    expect(body.updated).toEqual(["a"]);
    expect(body.skipped).toContainEqual({
      id: "b",
      reason: "Bunny encoding not finished (status 0)",
    });
  });

  it("returns 200 with an empty update when nothing is movable", async () => {
    h.state.results["Video"] = [{ data: [VIDEO("b", "REMOVED")], error: null }];

    const res = await PATCH(patchReq({ ids: ["b"], status: "PUBLISHED" }));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body).toMatchObject({ ok: true, count: 0, updated: [] });
    expect(body.skipped).toHaveLength(1);
    expect(h.state.queries.some((q) => q.updated !== undefined)).toBe(false);
  });

  it("records the decision and the reason on removal", async () => {
    h.state.results["Video"] = [
      { data: [VIDEO("a", "FLAGGED")], error: null },
      { data: [{ id: "a" }], error: null },
    ];

    const res = await PATCH(patchReq({ ids: ["a"], status: "REMOVED", reason: "  Sexual content  " }));
    expect(res.status).toBe(200);

    const update = h.state.queries.find((q) => q.updated !== undefined);
    expect(update!.updated).toMatchObject({
      status: "REMOVED",
      moderationDecision: "MANUAL_REMOVED",
      rejectionReason: "Sexual content",
    });
  });
});
