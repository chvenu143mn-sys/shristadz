import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => {
  const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
  function builder(table: string) {
    const q: any = {};
    for (const m of ["select", "eq", "gte", "limit"]) {
      q[m] = (...args: any[]) => {
        calls.push({ table, method: m, args });
        return q;
      };
    }
    q.then = (onF: any, onR: any) => {
      if (table === "interaction_events") {
        return Promise.resolve({
          data: [
            { target_id: "a", meta: { variant: "a" } },
            { target_id: "b", meta: { variant: "b" } },
          ],
          error: null,
        }).then(onF, onR);
      }
      return Promise.resolve({ data: [], error: null }).then(onF, onR);
    };
    return q;
  }
  return { calls, admin: { from: (t: string) => builder(t) } };
});

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({ user: { id: "admin-1" } })),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));

import { GET } from "./route";

describe("GET /api/landing-tests  -  real column names", () => {
  beforeEach(() => {
    h.calls.length = 0;
  });

  it("queries event_type and created_at, never type/createdAt/variant", async () => {
    const res = await GET(new Request("http://localhost/api/landing-tests"));
    expect(res.status).toBe(200);
    const selects = h.calls.filter(
      (c) => c.table === "interaction_events" && c.method === "select"
    );
    expect(selects.length).toBeGreaterThan(0);
    for (const s of selects) {
      expect(String(s.args[0])).not.toContain("variant");
      expect(String(s.args[0])).not.toMatch(/\btype\b/);
    }
    const eqs = h.calls.filter(
      (c) => c.table === "interaction_events" && c.method === "eq"
    );
    expect(eqs.map((e) => e.args[0])).toContain("event_type");
    const gtes = h.calls.filter(
      (c) => c.table === "interaction_events" && c.method === "gte"
    );
    expect(gtes[0].args[0]).toBe("created_at");
  });

  it("falls back to existing landing_tests columns only", async () => {
    const res = await GET(new Request("http://localhost/api/landing-tests"));
    const json = await res.json();
    expect(Array.isArray(json.rows)).toBe(true);
    const ltSelects = h.calls.filter(
      (c) => c.table === "landing_tests" && c.method === "select"
    );
    for (const s of ltSelects) {
      expect(String(s.args[0])).not.toContain("views");
      expect(String(s.args[0])).not.toContain("conversions");
    }
  });
});
