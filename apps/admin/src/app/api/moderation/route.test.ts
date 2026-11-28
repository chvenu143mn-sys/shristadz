import { describe, expect, it, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => {
  type Result = { data?: any; error?: any; count?: number | null };
  const state = {
    results: {} as Record<string, Result[]>,
    calls: [] as Array<{ table: string; method: string; args: any[] }>,
    rpcs: [] as Array<{ fn: string; args: any }>,
    rpcResult: { ok: true } as any,
  };
  const dequeue = (table: string): Result => {
    const queue = state.results[table];
    return queue && queue.length ? queue.shift()! : { data: [], error: null };
  };
  function builder(table: string) {
    const q: any = {};
    for (const method of ["select", "eq", "in", "gte", "order", "or", "limit", "update"]) {
      q[method] = (...args: any[]) => {
        if (["select", "eq", "in", "gte", "or", "limit", "update"].includes(method)) {
          state.calls.push({ table, method, args });
        }
        return q;
      };
    }
    q.maybeSingle = async () => dequeue(table);
    q.then = (onF: any, onR: any) => Promise.resolve(dequeue(table)).then(onF, onR);
    return q;
  }
  return {
    state,
    admin: {
      from: (table: string) => builder(table),
      rpc: async (fn: string, args: any) => {
        state.rpcs.push({ fn, args });
        return { data: state.rpcResult, error: null };
      },
    },
  };
});

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({
    user: { id: "admin-1", role: "ADMIN", isAdmin: true },
  })),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));
vi.mock("@/lib/bunny-signed-assets", () => ({ getBunnySignedAssetUrls: vi.fn(async () => null) }));
vi.mock("@/lib/bunny-readiness", () => ({
  bunnyPlaybackReady: vi.fn(async () => ({ ready: true })),
}));
vi.mock("@/lib/audit", () => ({ logAdminAction: vi.fn(async () => {}) }));
vi.mock("@/lib/notify", () => ({
  notifyUser: vi.fn(async () => {}),
  notifyUsers: vi.fn(async () => {}),
  videoStatusAlert: vi.fn(() => ({ title: "Status changed", body: "Your video changed status." })),
}));

import { GET, PATCH } from "./route";
import { encodeVideoCursor, parseVideoCursor, videoAfterFilter } from "@/lib/review-cursor";

const ID_A = "11111111-1111-1111-1111-111111111111";
const ID_B = "22222222-2222-2222-2222-222222222222";
const ID_C = "33333333-3333-3333-3333-333333333333";
const AT = "2026-11-25T05:53:41.55";

function get(query = ""): Promise<Response> {
  return GET(new Request(`http://localhost/api/moderation${query}`) as any) as Promise<Response>;
}

function videoRow(id: string, riskScore: number, createdAt: string) {
  return {
    id,
    title: `Video ${id.slice(0, 4)}`,
    description: null,
    thumbnailUrl: null,
    videoUrl: null,
    status: "PENDING",
    viewCount: 0,
    createdAt,
    riskScore,
    moderationDecision: "AUTO_HELD",
    moderationReasons: [],
    moderatedAt: null,
    creator: { id: "creator-1", name: "Creator", username: "creator", image: null, plan: "FREE", planStatus: null },
  };
}

/** Seeds the two list queries, then the three count queries, in call order. */
function seed(videos: any[], reports: any[] = []) {
  h.state.results["Video"] = [
    { data: videos, error: null },
    { count: videos.length, error: null },
    { count: 0, error: null },
  ];
  h.state.results["Report"] = [{ data: reports, error: null }, { count: reports.length, error: null }];
}

describe("GET /api/moderation — keyset paging", () => {
  beforeEach(() => {
    h.state.results = {};
    h.state.calls = [];
  });

  it("rejects a malformed cursor before touching the database", async () => {
    const res = await get("?videoCursor=not-a-cursor");
    expect(res.status).toBe(400);
    expect(h.state.calls).toEqual([]);
  });

  it("rejects a malformed report cursor", async () => {
    const res = await get("?reportCursor=%%%");
    expect(res.status).toBe(400);
    expect(h.state.calls).toEqual([]);
  });

  it("asks for one row past the limit and returns a cursor for the last shown row", async () => {
    seed([
      videoRow(ID_A, 90, AT),
      videoRow(ID_B, 50, "2026-11-24T10:00:00"),
      videoRow(ID_C, 10, "2026-11-23T10:00:00"),
    ]);
    const res = await get("?limit=2");
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.flagged.map((v: any) => v.id)).toEqual([ID_A, ID_B]);
    expect(parseVideoCursor(body.videoNext)).toEqual({
      ok: true,
      value: { riskScore: 50, createdAt: "2026-11-24T10:00:00", id: ID_B },
    });
    // Three rows were returned for a limit of two: page two exists.
    expect(h.state.calls.find((c) => c.method === "limit" && c.table === "Video")?.args[0]).toBe(3);
  });

  it("emits no cursor when the queue is exhausted", async () => {
    seed([videoRow(ID_A, 90, AT)]);
    const body = await (await get("?limit=2")).json();
    expect(body.videoNext).toBeNull();
    expect(body.reportNext).toBeNull();
  });

  it("passes the cursor through the same predicate the queue orders by", async () => {
    seed([videoRow(ID_C, 10, "2026-11-23T10:00:00")]);
    const cursor = { riskScore: 50, createdAt: AT, id: ID_B };
    const res = await get(`?videoCursor=${encodeVideoCursor(cursor)}`);
    expect(res.status).toBe(200);

    const call = h.state.calls.find((c) => c.method === "or" && c.table === "Video");
    expect(call?.args[0]).toBe(videoAfterFilter(cursor));
  });

  it("keeps the server order instead of re-sorting by creator priority", async () => {
    // The priority creator is second; a re-sort would move it to the front and
    // desync the cursor from the last row shown.
    const priority = videoRow(ID_B, 50, "2026-11-24T10:00:00");
    priority.creator.plan = "GOLD";
    priority.creator.planStatus = "ACTIVE";
    seed([videoRow(ID_A, 90, AT), priority, videoRow(ID_C, 10, "2026-11-23T10:00:00")]);

    const body = await (await get("?limit=2")).json();
    expect(body.flagged.map((v: any) => v.id)).toEqual([ID_A, ID_B]);
    expect(body.flagged[1].priority).toBe(true);
  });
});

describe("GET /api/moderation — filters", () => {
  beforeEach(() => {
    h.state.results = {};
    h.state.calls = [];
  });

  it("rejects an invalid filter before touching the database", async () => {
    const res = await get("?minRisk=abc");
    expect(res.status).toBe(400);
    expect(h.state.calls).toEqual([]);
  });

  it("narrows the query instead of filtering the page", async () => {
    seed([videoRow(ID_A, 90, AT)]);
    const res = await get("?status=flagged&minRisk=60&duplicates=1");
    expect(res.status).toBe(200);

    expect(h.state.calls.find((c) => c.method === "in" && c.table === "Video")?.args).toEqual([
      "status",
      ["FLAGGED"],
    ]);
    expect(h.state.calls.find((c) => c.method === "gte")?.args).toEqual(["riskScore", 60]);
    expect(
      h.state.calls.find((c) => c.method === "eq" && c.args[0] === "moderationDecision")?.args
    ).toEqual(["moderationDecision", "AUTO_DUPLICATE"]);
  });

  it("counts the filtered set for the pager but keeps the backlog global", async () => {
    h.state.results["Video"] = [
      { data: [videoRow(ID_A, 90, AT)], error: null },
      { count: 7, error: null },
      { count: 2, error: null },
      { count: 2, error: null },
    ];
    h.state.results["Report"] = [{ data: [], error: null }, { count: 0, error: null }];

    const body = await (await get("?minRisk=60")).json();
    expect(body.videoFilteredTotal).toBe(2);
    expect(body.totalReview).toBe(9);
    expect(body.totalPending).toBe(7);
  });

  it("skips the filtered count entirely when nothing is narrowed", async () => {
    seed([videoRow(ID_A, 90, AT)]);
    const body = await (await get("")).json();
    expect(body.videoFilteredTotal).toBeNull();
    // list + pending + flagged, and no fourth count for a filter that is not set.
    expect(h.state.calls.filter((c) => c.method === "select" && c.table === "Video")).toHaveLength(3);
  });
});

function patch(body: unknown): Promise<Response> {
  return PATCH(
    new Request("http://localhost/api/moderation", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }) as any,
  ) as Promise<Response>;
}

function seedVerdict(
  before: Record<string, unknown> | null = {
    status: "PENDING",
    creatorId: "creator-1",
    title: "Video",
    videoUrl: "https://cdn.example/v.m3u8",
  },
  creator: Record<string, unknown> | null = { id: "creator-1", role: "USER", isAdmin: false },
  rpcResult: any = { ok: true },
) {
  h.state.results["Video"] = [{ data: before }];
  h.state.results["User"] = [{ data: creator }];
  h.state.rpcResult = rpcResult;
}

describe("PATCH /api/moderation — one RPC per verdict", () => {
  beforeEach(() => {
    h.state.results = {};
    h.state.calls = [];
    h.state.rpcs = [];
    h.state.rpcResult = { ok: true };
  });

  it("rejects a malformed reason before reading anything", async () => {
    const res = await patch({ id: ID_A, status: "REJECTED", reason: "   " });
    expect(res.status).toBe(400);
    expect(h.state.calls).toEqual([]);
    expect(h.state.rpcs).toEqual([]);
  });

  it("rejects an unknown status", async () => {
    const res = await patch({ id: ID_A, status: "DELETED", reason: "nope" });
    expect(res.status).toBe(400);
    expect(h.state.rpcs).toEqual([]);
  });

  it("rejects a transition the state machine forbids", async () => {
    seedVerdict({ status: "PUBLISHED", creatorId: "creator-1", title: "Video", videoUrl: null });
    const res = await patch({ id: ID_A, status: "PENDING", reason: "nope" });
    expect(res.status).toBe(400);
    expect(h.state.rpcs).toEqual([]);
  });

  it("records the verdict through the RPC and never writes the row directly", async () => {
    seedVerdict();

    const res = await patch({ id: ID_A, status: "REJECTED", reason: "Off policy" });

    expect(res.status).toBe(200);
    expect(h.state.rpcs).toHaveLength(1);
    const [{ fn, args }] = h.state.rpcs;
    expect(fn).toBe("record_moderation_verdict");
    expect(args).toEqual({
      p_video_id: ID_A,
      p_expected_status: "PENDING",
      p_status: "REJECTED",
      p_decision: "MANUAL_REJECTED",
      p_reason: "Off policy",
      p_action_key: `single:${ID_A}:PENDING->REJECTED`,
      p_actor_id: "admin-1",
    });
    expect(h.state.calls.filter((c) => c.method === "update")).toEqual([]);
  });

  it("409s a lost race instead of overwriting the newer verdict", async () => {
    seedVerdict(undefined, undefined, { ok: false, error: "STATUS_CHANGED" });
    const res = await patch({ id: ID_A, status: "REJECTED", reason: "Off policy" });
    expect(res.status).toBe(409);
  });

  it("404s a video that disappeared between the read and the verdict", async () => {
    seedVerdict(null, null, { ok: false, error: "NOT_FOUND" });
    const res = await patch({ id: ID_A, status: "REJECTED", reason: "Off policy" });
    expect(res.status).toBe(404);
  });

  it("allows a DB SUPER_ADMIN to moderate another admin's video", async () => {
    seedVerdict(
      { status: "PENDING", creatorId: "peer-admin", title: "Video", videoUrl: "https://cdn.example/v.m3u8" },
      { id: "peer-admin", role: "ADMIN", isAdmin: true }
    );
    h.state.results["User"].push(
      { data: { admin_role: "SUPER_ADMIN" } },
      { data: { isAdmin: true, role: "ADMIN" } }
    );

    const res = await patch({ id: ID_A, status: "REJECTED", reason: "Off policy" });

    expect(res.status).toBe(200);
    expect(h.state.rpcs).toHaveLength(1);
  });

  it("denies a peer admin who is not a DB SUPER_ADMIN", async () => {
    seedVerdict(
      { status: "PENDING", creatorId: "peer-admin", title: "Video", videoUrl: "https://cdn.example/v.m3u8" },
      { id: "peer-admin", role: "ADMIN", isAdmin: true }
    );
    h.state.results["User"].push(
      { data: { admin_role: "ADMIN" } },
      { data: { isAdmin: true, role: "ADMIN" } }
    );

    const res = await patch({ id: ID_A, status: "REJECTED", reason: "Off policy" });

    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("Only a super user can moderate another admin");
    expect(h.state.rpcs).toEqual([]);
  });

  it("still forbids a DB SUPER_ADMIN from moderating their own video", async () => {
    seedVerdict(
      { status: "PENDING", creatorId: "admin-1", title: "Video", videoUrl: "https://cdn.example/v.m3u8" },
      { id: "admin-1", role: "ADMIN", isAdmin: true }
    );
    h.state.results["User"].push(
      { data: { admin_role: "SUPER_ADMIN" } },
      { data: { isAdmin: true, role: "ADMIN" } }
    );

    const res = await patch({ id: ID_A, status: "REJECTED", reason: "Off policy" });

    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("You cannot moderate your own content");
    expect(h.state.rpcs).toEqual([]);
  });
});
