import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => {
  const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
  function builder(table: string) {
    const q: any = {};
    for (const m of ["select", "eq", "update", "delete", "is", "or"]) {
      q[m] = (...args: any[]) => {
        calls.push({ table, method: m, args });
        return q;
      };
    }
    q.maybeSingle = async () => {
      if (table === "User") {
        return {
          data: {
            id: "u1",
            accountStatus: "DELETION_PENDING",
            purgeAt: new Date(Date.now() - 1000).toISOString(),
            email: "a@x.test",
          },
          error: null,
        };
      }
      return { data: null, error: null };
    };
    q.then = (onF: any, onR: any) => Promise.resolve({ data: [], error: null }).then(onF, onR);
    return q;
  }
  return {
    calls,
    admin: {
      from: (t: string) => builder(t),
      auth: { admin: { deleteUser: async () => ({ error: null }) } },
    },
  };
});

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({ user: { id: "admin-1" } })),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));
vi.mock("@/lib/audit", () => ({ logAdminAction: vi.fn(async () => undefined) }));
vi.mock("@/lib/api-error", () => ({
  adminError: (_req: unknown, msg: string, status: number) =>
    new Response(JSON.stringify({ error: msg }), { status }),
}));

import { POST } from "./route";

function req() {
  return new Request("http://localhost/api/users/u1/purge", {
    method: "POST",
    body: JSON.stringify({ userId: "u1" }),
    headers: { "content-type": "application/json" },
  }) as any;
}

describe("POST /api/users/[id]/purge  -  interaction_events and watch_progress columns", () => {
  beforeEach(() => {
    h.calls.length = 0;
  });

  it("nulls viewer_id, not user_id, on interaction_events", async () => {
    await POST(req(), { params: Promise.resolve({ id: "u1" }) });
    const updates = h.calls.filter(
      (c) => c.table === "interaction_events" && c.method === "update"
    );
    expect(updates.length).toBeGreaterThan(0);
    expect(updates[0].args[0]).toEqual({ viewer_id: null });
    const eqs = h.calls.filter(
      (c) => c.table === "interaction_events" && c.method === "eq"
    );
    expect(eqs[0].args[0]).toBe("viewer_id");
  });

  it("deletes watch_progress by viewer_id, not user_id", async () => {
    await POST(req(), { params: Promise.resolve({ id: "u1" }) });
    const dels = h.calls.filter((c) => c.table === "watch_progress");
    expect(dels.length).toBeGreaterThan(0);
    const eq = dels.find((c) => c.method === "eq");
    expect(eq?.args[0]).toBe("viewer_id");
  });
});
