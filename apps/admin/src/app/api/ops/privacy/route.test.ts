import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => {
  type Result = { data: unknown; error: unknown; count?: number | null };
  const state = {
    selects: [] as Array<{ table: string; columns: string; options: unknown }>,
    deletionResult: { data: [], error: null, count: 0 } as Result,
    consentResult: { data: [], error: null, count: 0 } as Result,
    authResult: null as unknown,
    queries: 0,
  };

  function builder(table: string, result: Result) {
    const q: Record<string, unknown> = {};
    const chain = () => q;
    let wantsCount = false;
    q.select = (columns: string, options?: unknown) => {
      state.selects.push({ table, columns, options });
      wantsCount = (options as { count?: string } | undefined)?.count === "exact";
      return q;
    };
    for (const method of ["eq", "order", "limit"]) q[method] = chain;
    q.then = (onFulfilled: unknown, onRejected: unknown) =>
      Promise.resolve({ ...result, count: wantsCount ? result.count ?? null : null }).then(
        onFulfilled as never,
        onRejected as never
      );
    return q;
  }

  return { state, builder };
});

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => h.state.authResult ?? { user: { id: "admin-1" } }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      h.state.queries += 1;
      return h.builder(table, table === "User" ? h.state.deletionResult : h.state.consentResult);
    },
  }),
}));
vi.mock("@/lib/api-error", () => ({
  adminError: (_req: unknown, message: string, status: number) =>
    new Response(JSON.stringify({ error: message }), { status }),
}));

import { GET } from "./route";

function request() {
  return new Request("http://localhost/api/ops/privacy") as never;
}

describe("GET /api/ops/privacy", () => {
  beforeEach(() => {
    h.state.selects.length = 0;
    h.state.queries = 0;
    h.state.authResult = null;
    h.state.deletionResult = { data: [], error: null, count: 0 };
    h.state.consentResult = { data: [], error: null, count: 0 };
  });

  it("requests exact counts for both reads", async () => {
    await GET(request());

    expect(h.state.selects).toHaveLength(2);
    for (const select of h.state.selects) {
      expect(select.options).toEqual({ count: "exact" });
    }
  });

  it("returns real totals when rows exist", async () => {
    h.state.deletionResult = {
      data: [
        {
          id: "u1",
          name: "Ada",
          username: "ada",
          email: "ada@example.test",
          purgeAt: "2026-12-01T00:00:00.000Z",
          deletedAt: null,
        },
      ],
      error: null,
      count: 7,
    };
    h.state.consentResult = {
      data: [
        {
          id: "c1",
          user_id: "u1",
          purpose: "ANALYTICS",
          status: "active",
          granted_at: "2026-11-01T00:00:00.000Z",
          withdrawn_at: null,
          denied_at: null,
          updated_at: "2026-11-02T00:00:00.000Z",
        },
      ],
      error: null,
      count: 49,
    };

    const res = await GET(request());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.deletions.total).toBe(7);
    expect(body.consents.total).toBe(49);
    expect(body.deletions.pending[0]).toMatchObject({ id: "u1", email: "ada@example.test" });
    expect(body.consents.recent[0]).toMatchObject({
      id: "c1",
      userId: "u1",
      purpose: "ANALYTICS",
      grantedAt: "2026-11-01T00:00:00.000Z",
      withdrawnAt: null,
      deniedAt: null,
    });
  });

  it("returns an empty success for a genuinely empty queue", async () => {
    const res = await GET(request());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({
      deletions: { total: 0, pending: [] },
      consents: { total: 0, recent: [] },
    });
  });

  it("fails loudly when the deletions query errors", async () => {
    h.state.deletionResult = {
      data: null,
      error: { message: 'permission denied for table "User"' },
      count: null,
    };

    const res = await GET(request());
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body).toEqual({ error: "Failed to fetch privacy requests" });
    expect(JSON.stringify(body)).not.toContain("permission denied");
  });

  it("fails loudly when the consents query errors", async () => {
    h.state.consentResult = {
      data: null,
      error: { message: "connection terminated unexpectedly" },
      count: null,
    };

    const res = await GET(request());
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body).toEqual({ error: "Failed to fetch privacy requests" });
    expect(JSON.stringify(body)).not.toContain("connection terminated");
  });

  it("passes the admin gate failure through without querying", async () => {
    h.state.authResult = {
      error: new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 }),
    };

    const res = await GET(request());

    expect(res.status).toBe(403);
    expect(h.state.queries).toBe(0);
  });
});
