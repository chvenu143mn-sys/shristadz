import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

const h = vi.hoisted(() => {
  type Result = { data?: any; error?: any; count?: number | null };
  const state = {
    queries: [] as Array<{ table: string; ors: string[]; selectOpts: unknown; inserted?: unknown; updated?: unknown }>,
    results: {} as Record<string, Result[]>,
  };
  const dequeue = (table: string): Result => {
    const queue = state.results[table];
    return queue && queue.length ? queue.shift()! : { data: [], error: null };
  };
  function builder(table: string) {
    const record = { table, ors: [] as string[], selectOpts: undefined as unknown, inserted: undefined as unknown, updated: undefined as unknown };
    state.queries.push(record);
    const q: any = {};
    for (const m of ["select", "insert", "update", "delete", "eq", "order", "limit", "or"]) {
      q[m] = (...args: any[]) => {
        if (m === "select") record.selectOpts = args[1];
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

import { GET, POST } from "./route";

function postReq(body: unknown): NextRequest {
  return new Request("http://localhost/api/deals", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  }) as NextRequest;
}

describe("POST /api/deals  -  marketplace url allowlist (review finding I2)", () => {
  beforeEach(() => {
    h.state.queries.length = 0;
    h.state.results = {};
  });

  it("rejects an https URL outside the allowlist before any write", async () => {
    const res = await POST(
      postReq({ title: "Deal title", brandId: "u1", url: "https://shop.example.com/deal" })
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/approved store link/);
    expect(h.state.queries.some((q) => q.inserted !== undefined)).toBe(false);
  });

  it("rejects a non-https URL", async () => {
    const res = await POST(postReq({ title: "Deal title", brandId: "u1", url: "http://amazon.in/dp/B0ABC" }));
    expect(res.status).toBe(400);
    expect(h.state.queries.some((q) => q.inserted !== undefined)).toBe(false);
  });

  it("creates the deal when the URL is on the allowlist", async () => {
    h.state.results["Deal"] = [{ data: { id: "d1" }, error: null }];
    const res = await POST(
      postReq({ title: "Deal title", brandId: "u1", url: "https://www.amazon.in/dp/B0ABC" })
    );
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(true);
    const insert = h.state.queries.find((q) => q.inserted !== undefined);
    expect((insert!.inserted as any).url).toBe("https://www.amazon.in/dp/B0ABC");
  });
});

describe("GET /api/deals  -  server-side search with exact total (review finding I3)", () => {
  beforeEach(() => {
    h.state.queries.length = 0;
    h.state.results = {};
  });

  it("pushes the q needle into SQL and returns the untruncated count", async () => {
    h.state.results["User"] = [{ data: [{ id: "11111111-1111-1111-1111-111111111111" }], error: null }];
    h.state.results["Deal"] = [
      {
        data: [
          { id: "d1", title: "Seeded deal one", status: "ACTIVE", discountPercent: 10, endsAt: null, createdAt: "2026-10-01", tapCount: 0, brandId: "b1", brand: { name: "Acme", username: "acme" } },
          { id: "d2", title: "Seeded deal two", status: "ACTIVE", discountPercent: 20, endsAt: null, createdAt: "2026-10-02", tapCount: 0, brandId: "b2", brand: { name: "Beta", username: "beta" } },
        ],
        error: null,
        count: 137,
      },
    ];

    const res = await GET(new Request("http://localhost/api/deals?q=special") as NextRequest);
    expect(res.status).toBe(200);
    const body = await res.json();

    const dealQ = h.state.queries.find((q) => q.table === "Deal");
    expect(dealQ).toBeDefined();
    expect(dealQ!.selectOpts).toMatchObject({ count: "exact" });
    expect(dealQ!.ors.length).toBeGreaterThan(0);
    expect(dealQ!.ors.join(" ")).toMatch(/title\.ilike\.[^,]*special/i);
    expect(dealQ!.ors.join(" ")).toMatch(/brandId\.in\./);

    const userQ = h.state.queries.find((q) => q.table === "User");
    expect(userQ).toBeDefined();
    expect(userQ!.ors.join(" ")).toMatch(/name\.ilike\.[^,]*special/i);

    expect(body.total).toBe(137);
    expect(body.deals).toHaveLength(2);
    expect(body.deals[0].title).toBe("Seeded deal one");
  });

  it("still reports the full catalog total when no q is passed", async () => {
    h.state.results["Deal"] = [
      {
        data: [
          { id: "d1", title: "Seeded deal one", status: "ACTIVE", discountPercent: 10, endsAt: null, createdAt: "2026-10-01", tapCount: 0, brandId: "b1", brand: { name: "Acme", username: "acme" } },
        ],
        error: null,
        count: 500,
      },
    ];
    const res = await GET(new Request("http://localhost/api/deals") as NextRequest);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(500);
    const dealQ = h.state.queries.find((q) => q.table === "Deal");
    expect(dealQ!.selectOpts).toMatchObject({ count: "exact" });
    expect(dealQ!.ors).toHaveLength(0);
  });

  it("returns nothing when the needle sanitizes away entirely", async () => {
    h.state.results["Deal"] = [
      { data: [{ id: "d1", title: "Seeded deal one", status: "ACTIVE", discountPercent: 10, endsAt: null, createdAt: "2026-10-01", tapCount: 0, brandId: "b1", brand: { name: "Acme", username: "acme" } }], error: null, count: 500 },
    ];
    const res = await GET(new Request("http://localhost/api/deals?q=%22") as NextRequest);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.deals).toHaveLength(0);
    expect(body.total).toBe(0);
  });
});
