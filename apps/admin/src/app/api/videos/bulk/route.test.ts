import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const state = {
    videos: [] as any[],
    rpcCalls: [] as Array<{ fn: string; args: any }>,
    rpcReply: { ok: true, updated: [], skipped: [] } as any,
    rpcError: null as any,
    updates: [] as any[],
    audits: [] as any[],
  };
  function builder(table: string) {
    if (table !== "Video") throw new Error(`unexpected table ${table}`);
    const q: any = {};
    const ids: string[] = [];
    for (const method of ["select", "eq"]) q[method] = () => q;
    q.in = (_column: string, values: string[]) => {
      ids.push(...values);
      return q;
    };
    q.update = (payload: any) => {
      state.updates.push(payload);
      return q;
    };
    q.then = (onF: any, onR: any) => {
      const rows = state.videos.filter((row) => ids.length === 0 || ids.includes(row.id));
      return Promise.resolve({ data: rows, error: null }).then(onF, onR);
    };
    return q;
  }
  return {
    state,
    admin: {
      from: (table: string) => builder(table),
      rpc: async (fn: string, args: any) => {
        state.rpcCalls.push({ fn, args });
        return { data: state.rpcReply, error: state.rpcError };
      },
    },
  };
});

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({ user: { id: "admin-1" } })),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));
vi.mock("@/lib/audit", () => ({
  logAdminAction: vi.fn(async (input: any) => {
    h.state.audits.push(input);
  }),
}));
vi.mock("@/lib/notify", () => ({
  notifyUsers: vi.fn(async () => {}),
  videoStatusAlert: vi.fn(() => ({ title: "Status changed", body: "Your video changed status." })),
}));
vi.mock("@/lib/bunny-readiness", () => ({
  bunnyPlaybackReady: vi.fn(async () => ({ ready: true })),
}));

import { PATCH } from "./route";

const ID_A = "11111111-1111-1111-1111-111111111111";
const ID_B = "22222222-2222-2222-2222-222222222222";
const ID_C = "33333333-3333-3333-3333-333333333333";
const ID_MISSING = "44444444-4444-4444-4444-444444444444";

function row(id: string, status = "PENDING") {
  return { id, status, creatorId: "creator-1", title: "Video", videoUrl: "https://cdn.example/v.m3u8" };
}

function patch(body: unknown): Promise<Response> {
  return PATCH(
    new Request("http://localhost/api/videos/bulk", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }) as any,
  ) as Promise<Response>;
}

beforeEach(() => {
  h.state.videos = [row(ID_A), row(ID_B)];
  h.state.rpcCalls = [];
  h.state.rpcReply = { ok: true, updated: [ID_A, ID_B], skipped: [] };
  h.state.rpcError = null;
  h.state.updates = [];
  h.state.audits = [];
});

describe("PATCH /api/videos/bulk — one RPC per click", () => {
  it("journals the whole batch in a single RPC keyed by one batch id", async () => {
    const res = await patch({ ids: [ID_A, ID_B], status: "REJECTED", reason: "Off policy" });

    expect(res.status).toBe(200);
    expect(h.state.rpcCalls).toHaveLength(1);
    const [{ fn, args }] = h.state.rpcCalls;
    expect(fn).toBe("record_moderation_bulk_verdict");
    expect(args.p_video_ids).toEqual([ID_A, ID_B]);
    expect(args.p_expected).toEqual({ [ID_A]: "PENDING", [ID_B]: "PENDING" });
    expect(args.p_status).toBe("REJECTED");
    expect(args.p_decision).toBe("MANUAL_REJECTED");
    expect(args.p_action_key).toMatch(/^bulk:[0-9a-f-]{36}$/);
    expect(args.p_actor_id).toBe("admin-1");

    const body = await res.json();
    expect(body.count).toBe(2);
    expect(body.updated).toEqual([ID_A, ID_B]);
  });

  it("never writes a Video row directly", async () => {
    await patch({ ids: [ID_A], status: "REJECTED", reason: "Off policy" });
    expect(h.state.updates).toEqual([]);
  });

  it("groups the per-video audit rows under the same batch id", async () => {
    await patch({ ids: [ID_A, ID_B], status: "REJECTED", reason: "Off policy" });

    expect(h.state.audits).toHaveLength(2);
    const batchIds = new Set(h.state.audits.map((a) => a.after.batchId));
    expect(batchIds.size).toBe(1);
    expect(h.state.audits[0].after.batchId).toMatch(/^[0-9a-f-]{36}$/);
    expect(h.state.audits.map((a) => a.resourceId)).toEqual([ID_A, ID_B]);
  });

  it("surfaces the RPC's per-item skips instead of reporting a clean sweep", async () => {
    h.state.rpcReply = {
      ok: true,
      updated: [ID_A],
      skipped: [{ id: ID_B, reason: "STATUS_CHANGED" }],
    };

    const res = await patch({ ids: [ID_A, ID_B], status: "REJECTED", reason: "Off policy" });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.count).toBe(1);
    expect(body.updated).toEqual([ID_A]);
    expect(body.skipped).toEqual([{ id: ID_B, reason: "STATUS_CHANGED" }]);
  });

  it("reports missing and non-transitionable ids without feeding them to the RPC", async () => {
    h.state.videos = [row(ID_A, "REJECTED"), row(ID_C, "PUBLISHED")];

    const res = await patch({ ids: [ID_A, ID_C, ID_MISSING], status: "PENDING", reason: "Mistake" });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(h.state.rpcCalls[0].args.p_video_ids).toEqual([ID_A]);
    expect(h.state.rpcCalls[0].args.p_expected).toEqual({ [ID_A]: "REJECTED" });
    const reasons = body.skipped.map((s: any) => s.id).sort();
    expect(reasons).toEqual([ID_C, ID_MISSING].sort());
  });

  it("skips unready videos on a publish sweep and calls no RPC when none are ready", async () => {
    const { bunnyPlaybackReady } = await import("@/lib/bunny-readiness");
    vi.mocked(bunnyPlaybackReady).mockResolvedValue({ ready: false, reason: "not encoded" } as any);

    const res = await patch({ ids: [ID_A], status: "PUBLISHED" });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.count).toBe(0);
    expect(body.skipped).toEqual([{ id: ID_A, reason: "not encoded" }]);
    expect(h.state.rpcCalls).toEqual([]);
  });

  it("500s a rejected RPC instead of claiming success", async () => {
    h.state.rpcReply = { ok: false, error: "boom" };

    const res = await patch({ ids: [ID_A], status: "REJECTED", reason: "Off policy" });

    expect(res.status).toBe(500);
  });
});
