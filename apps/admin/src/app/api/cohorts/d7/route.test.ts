import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => {
  const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
  function builder(table: string) {
    const q: any = {};
    const methods = ["select", "eq", "in", "gte", "lt", "limit", "order"];
    for (const m of methods) {
      q[m] = (...args: any[]) => {
        calls.push({ table, method: m, args });
        return q;
      };
    }
    q.then = (onF: any, onR: any) => {
      const data = table === "User" ? [{ id: "u1" }] : [{ viewer_id: "u1" }];
      return Promise.resolve({ data, error: null }).then(onF, onR);
    };
    return q;
  }
  return { calls, admin: { from: (t: string) => builder(t) } };
});

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({ user: { id: "admin-1" } })),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));
vi.mock("@/lib/api-error", () => ({
  adminError: (_req: unknown, msg: string, status: number) =>
    new Response(JSON.stringify({ error: msg }), { status }),
}));

import { GET } from "./route";

describe("GET /api/cohorts/d7  -  interaction_events column names", () => {
  beforeEach(() => {
    h.calls.length = 0;
  });

  it("queries viewer_id and created_at, not userId/createdAt", async () => {
    const res = await GET(new Request("http://localhost/api/cohorts/d7"));
    expect(res.status).toBe(200);
    const selects = h.calls.filter((c) => c.table === "interaction_events" && c.method === "select");
    expect(selects.length).toBeGreaterThan(0);
    expect(selects[0].args[0]).toContain("viewer_id");
    expect(String(selects[0].args[0])).not.toContain("userId");

    const inCalls = h.calls.filter((c) => c.table === "interaction_events" && c.method === "in");
    expect(inCalls[0].args[0]).toBe("viewer_id");

    const gteCalls = h.calls.filter((c) => c.table === "interaction_events" && c.method === "gte");
    expect(gteCalls[0].args[0]).toBe("created_at");
  });
});
