import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

const h = vi.hoisted(() => {
  type Result = { data?: any; error?: any; count?: number | null };
  const state = {
    queries: [] as Array<{
      table: string;
      orderCalls: Array<[string, { ascending?: boolean }]>;
      rangeCalls: Array<[number, number]>;
      ors: string[];
      selectOpts: unknown;
    }>,
    results: {} as Record<string, Result[]>,
  };
  const dequeue = (table: string): Result => {
    const queue = state.results[table];
    return queue && queue.length ? queue.shift()! : { data: [], error: null };
  };
  function builder(table: string) {
    const record = {
      table,
      orderCalls: [] as Array<[string, { ascending?: boolean }]>,
      rangeCalls: [] as Array<[number, number]>,
      ors: [] as string[],
      selectOpts: undefined as unknown,
    };
    state.queries.push(record);
    const q: any = {};
    for (const m of ["select", "eq", "order", "range", "or"]) {
      q[m] = (...args: any[]) => {
        if (m === "select") record.selectOpts = args[1];
        if (m === "order") record.orderCalls.push([String(args[0]), (args[1] ?? {}) as { ascending?: boolean }]);
        if (m === "range") record.rangeCalls.push([Number(args[0]), Number(args[1])]);
        if (m === "or") record.ors.push(String(args[0]));
        return q;
      };
    }
    q.maybeSingle = async () => dequeue(table);
    q.single = async () => dequeue(table);
    q.then = (onF: any, onR: any) => Promise.resolve(dequeue(table)).then(onF, onR);
    return q;
  }
  const admin = {
    from: (table: string) => builder(table),
    rpc: async () => ({ error: null }),
  };
  return { state, admin };
});

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({ user: { id: "admin-1" } })),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));
vi.mock("@/lib/audit", () => ({ logAdminAction: vi.fn(async () => undefined) }));

import { GET } from "./route";

function getReq(url: string): NextRequest {
  return new Request(url) as NextRequest;
}

const baseRow = {
  id: "r1",
  reason: "spam",
  description: "",
  status: "OPEN",
  createdAt: "2026-10-01T00:00:00.000Z",
  commentId: null,
  profileId: null,
  creatorId: null,
  reporter: { id: "u1", name: "Reporter", username: "rep" },
  video: { id: "v1", title: "Video", description: "", creator: null },
  product: null,
};

const normalRow = { ...baseRow, id: "r-n", reason: "apple" };
const priorityRow = {
  ...baseRow,
  id: "r-p",
  reason: "zebra",
  video: { id: "v2", title: "Video 2", description: "", creator: { plan: "ACTIVE", planStatus: "ACTIVE" } },
};

describe("GET /api/reports - sort param mapping", () => {
  beforeEach(() => {
    h.state.queries.length = 0;
    h.state.results = {};
  });

  const reportQuery = () => h.state.queries.find((q) => q.table === "Report");

  it("defaults to createdAt desc and page range 0..19", async () => {
    h.state.results["Report"] = [{ data: [baseRow], error: null, count: 42 }];
    const res = await GET(getReq("http://localhost/api/reports"));
    expect(res.status).toBe(200);
    const q = reportQuery();
    expect(q!.orderCalls).toEqual([["createdAt", { ascending: false }]]);
    expect(q!.rangeCalls).toEqual([[0, 19]]);
  });

  it("maps sort=reason&dir=asc to order(reason, ascending)", async () => {
    h.state.results["Report"] = [{ data: [baseRow], error: null, count: 42 }];
    await GET(getReq("http://localhost/api/reports?sort=reason&dir=asc"));
    expect(reportQuery()!.orderCalls).toEqual([["reason", { ascending: true }]]);
  });

  it("maps sort=status&dir=desc to order(status, descending)", async () => {
    h.state.results["Report"] = [{ data: [baseRow], error: null, count: 42 }];
    await GET(getReq("http://localhost/api/reports?sort=status&dir=desc"));
    expect(reportQuery()!.orderCalls).toEqual([["status", { ascending: false }]]);
  });

  it("maps sort=date&dir=asc to order(createdAt, ascending)", async () => {
    h.state.results["Report"] = [{ data: [baseRow], error: null, count: 42 }];
    await GET(getReq("http://localhost/api/reports?sort=date&dir=asc"));
    expect(reportQuery()!.orderCalls).toEqual([["createdAt", { ascending: true }]]);
  });

  it("falls back to createdAt desc for an unknown sort column", async () => {
    h.state.results["Report"] = [{ data: [baseRow], error: null, count: 42 }];
    await GET(getReq("http://localhost/api/reports?sort=hacked&dir=desc"));
    expect(reportQuery()!.orderCalls).toEqual([["createdAt", { ascending: false }]]);
  });

  it("treats any dir other than asc as descending", async () => {
    h.state.results["Report"] = [{ data: [baseRow], error: null, count: 42 }];
    await GET(getReq("http://localhost/api/reports?sort=reason&dir=bogus"));
    expect(reportQuery()!.orderCalls).toEqual([["reason", { ascending: false }]]);
  });

  it("honors an explicit sort even when a priority row is present", async () => {
    // DB order (as if ordered by reason asc): normal first, priority second.
    h.state.results["Report"] = [{ data: [normalRow, priorityRow], error: null, count: 2 }];
    const res = await GET(getReq("http://localhost/api/reports?sort=reason&dir=asc"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.reports.map((r: any) => r.id)).toEqual(["r-n", "r-p"]);
  });

  it("keeps priority-first ordering for the default view", async () => {
    // Same data without sort params: priority row must come first.
    h.state.results["Report"] = [{ data: [normalRow, priorityRow], error: null, count: 2 }];
    const res = await GET(getReq("http://localhost/api/reports"));
    const body = await res.json();
    expect(body.reports.map((r: any) => r.id)).toEqual(["r-p", "r-n"]);
  });
});
