import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

const h = vi.hoisted(() => {
  type Result = { data?: any; error?: any };
  const state = {
    queries: [] as Array<{ table: string; ors: string[]; inserted?: unknown; updated?: unknown }>,
    results: {} as Record<string, Result[]>,
  };
  const dequeue = (table: string): Result => {
    const queue = state.results[table];
    return queue && queue.length ? queue.shift()! : { data: [], error: null };
  };
  function builder(table: string) {
    const record = { table, ors: [] as string[], inserted: undefined as unknown, updated: undefined as unknown };
    state.queries.push(record);
    const q: any = {};
    for (const m of ["select", "insert", "update", "delete", "eq", "order", "limit", "or"]) {
      q[m] = (...args: any[]) => {
        if (m === "or") record.ors.push(String(args[0]));
        if (m === "insert") record.inserted = args[0];
        if (m === "update") record.updated = args[0];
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
vi.mock("@/lib/notify", () => ({ dealStatusAlert: vi.fn(() => null), notifyUser: vi.fn(async () => undefined) }));

import { PATCH } from "./route";

const ctx = { params: Promise.resolve({ id: "d1" }) };

function patchReq(body: unknown): NextRequest {
  return new Request("http://localhost/api/deals/d1", {
    method: "PATCH",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  }) as NextRequest;
}

describe("PATCH /api/deals/[id]  -  marketplace url allowlist (review finding I2)", () => {
  beforeEach(() => {
    h.state.queries.length = 0;
    h.state.results = {};
  });

  it("rejects an https URL outside the allowlist without patching", async () => {
    h.state.results["Deal"] = [
      { data: { id: "d1", status: "DRAFT", title: "Seed", url: "https://www.amazon.in/dp/B0ABC" } },
    ];
    const res = await PATCH(patchReq({ url: "https://shop.example.com/deal" }), ctx);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/approved store link/);
    expect(h.state.queries.some((q) => q.updated !== undefined)).toBe(false);
  });

  it("rejects a non-https URL without patching", async () => {
    h.state.results["Deal"] = [
      { data: { id: "d1", status: "DRAFT", title: "Seed", url: "https://www.amazon.in/dp/B0ABC" } },
    ];
    const res = await PATCH(patchReq({ url: "http://amazon.in/dp/B0ABC" }), ctx);
    expect(res.status).toBe(400);
    expect(h.state.queries.some((q) => q.updated !== undefined)).toBe(false);
  });

  it("applies an allowlisted URL", async () => {
    h.state.results["Deal"] = [
      { data: { id: "d1", status: "DRAFT", title: "Seed", url: "https://www.amazon.in/dp/B0ABC" } },
      { data: { id: "d1", status: "DRAFT", title: "Seed", brandId: "u1" }, error: null },
    ];
    const res = await PATCH(patchReq({ url: "https://www.flipkart.com/item/y" }), ctx);
    expect(res.status).toBe(200);
    const update = h.state.queries.find((q) => q.updated !== undefined);
    expect((update!.updated as any).url).toBe("https://www.flipkart.com/item/y");
  });
});
