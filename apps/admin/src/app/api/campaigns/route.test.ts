import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => {
  type RpcResult = { data?: unknown; error?: unknown };
  const state = {
    sessionCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
    serviceCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
    sessionResult: { data: "campaign-1", error: null } as RpcResult,
    auditCalls: [] as Array<Record<string, unknown>>,
    auditThrows: false,
  };
  return {
    state,
    session: {
      rpc: async (fn: string, args: Record<string, unknown>) => {
        state.sessionCalls.push({ fn, args });
        return state.sessionResult;
      },
    },
    service: {
      rpc: async (fn: string, args: Record<string, unknown>) => {
        state.serviceCalls.push({ fn, args });
        return { data: null, error: null };
      },
    },
  };
});

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => h.session }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.service }));
vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({
    user: { id: "admin-1", role: "ADMIN", isAdmin: true },
  })),
}));
vi.mock("@/lib/audit", () => ({
  logAdminAction: vi.fn(async (input: Record<string, unknown>) => {
    h.state.auditCalls.push(input);
    if (h.state.auditThrows) throw new Error("audit table unavailable");
  }),
}));
vi.mock("@/lib/api-error", () => ({
  adminError: (_req: unknown, message: string, status: number) =>
    new Response(JSON.stringify({ error: message }), { status }),
}));

import { POST } from "./route";

function request(body: unknown = { title: "Launch", body: "New drop is live" }) {
  return new Request("http://localhost/api/campaigns", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  }) as never;
}

describe("POST /api/campaigns", () => {
  beforeEach(() => {
    h.state.sessionCalls.length = 0;
    h.state.serviceCalls.length = 0;
    h.state.auditCalls.length = 0;
    h.state.sessionResult = { data: "campaign-1", error: null };
    h.state.auditThrows = false;
  });

  it("creates the campaign through the signed-in admin's session", async () => {
    const res = await POST(request());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, id: "campaign-1" });
    expect(h.state.sessionCalls).toHaveLength(1);
    expect(h.state.sessionCalls[0].fn).toBe("create_notification_campaign");
    expect(h.state.sessionCalls[0].args).toMatchObject({
      p_title: "Launch",
      p_body: "New drop is live",
      p_audience: "all",
    });
    expect(
      h.state.serviceCalls.filter((c) => c.fn === "create_notification_campaign")
    ).toHaveLength(0);
  });

  it("records the verified admin as the audit actor", async () => {
    await POST(request());

    expect(h.state.auditCalls).toHaveLength(1);
    expect(h.state.auditCalls[0]).toMatchObject({
      action: "campaign.create",
      adminId: "admin-1",
    });
  });

  it("maps an authenticated-but-non-admin RPC denial to 403 and writes no audit row", async () => {
    h.state.sessionResult = { data: null, error: { message: "Admin role required" } };

    const res = await POST(request());

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Admin role required" });
    expect(h.state.auditCalls).toHaveLength(0);
  });

  it("maps an expired session to 401", async () => {
    h.state.sessionResult = { data: null, error: { message: "Not authenticated" } };

    const res = await POST(request());

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Not authenticated" });
    expect(h.state.auditCalls).toHaveLength(0);
  });

  it("returns a generic 500 for any other RPC failure without leaking database text", async () => {
    h.state.sessionResult = {
      data: null,
      error: { message: 'permission denied for table "notification_campaigns"' },
    };

    const res = await POST(request());
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body).toEqual({ error: "Failed to create campaign" });
    expect(JSON.stringify(body)).not.toContain("permission denied");
    expect(h.state.auditCalls).toHaveLength(0);
  });

  it("keeps the created campaign when only the audit write fails", async () => {
    h.state.auditThrows = true;

    const res = await POST(request());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, id: "campaign-1" });
    expect(h.state.sessionCalls).toHaveLength(1);
  });

  it("still validates the payload before calling the RPC", async () => {
    const res = await POST(request({ title: "", body: "x" }));

    expect(res.status).toBe(400);
    expect(h.state.sessionCalls).toHaveLength(0);
    expect(h.state.auditCalls).toHaveLength(0);
  });
});
