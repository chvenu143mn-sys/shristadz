import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  rpc: vi.fn(async (..._args: any[]): Promise<any> => ({ data: {}, error: null })),
  rateOk: true,
  subscription: null as null | { providerRef: string | null },
  cancel: vi.fn(async (..._args: any[]): Promise<any> => true),
  order: [] as string[],
  userId: "u1" as string | null,
}));
vi.mock("@/lib/session", () => ({
  getCurrentUser: vi.fn(async () => (h.userId ? { id: h.userId, email: "me@x.test" } : null)),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({ rpc: h.rpc })) }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: vi.fn(async () => {
    h.order.push("rate-limit");
    return { ok: h.rateOk, retryAfterMs: 3_600_000 };
  }),
  rateLimitedResponse: (_ms: number, _msg: string) => new Response("rate", { status: 429 }),
  ELITE_REQUEST: { limit: 5, windowMs: 3_600_000 },
}));
vi.mock("@/lib/entitlements", () => ({
  getSubscription: vi.fn(async () => {
    h.order.push("get-subscription");
    return h.subscription;
  }),
}));
vi.mock("@/lib/razorpay", () => ({
  cancelSubscriptionAtCycleEnd: h.cancel,
}));

import { GET, POST } from "./route";
import { getCurrentUser } from "@/lib/session";
import { cancelSubscriptionAtCycleEnd } from "@/lib/razorpay";

const post = (body: unknown) =>
  new Request("http://localhost/api/creator/elite", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  }) as any;

describe("GET /api/creator/elite", () => {
  beforeEach(() => {
    h.rpc.mockClear();
    h.order.length = 0;
    h.userId = "u1";
  });

  it("401s without a session", async () => {
    h.userId = null;
    expect((await GET()).status).toBe(401);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("returns the newest grant row and its state", async () => {
    h.rpc.mockResolvedValueOnce({
      data: [{ id: "g1", state: "OFFERED", validUntil: "2027-01-01T00:00:00.000Z", priorPlan: "GOLD" }],
      error: null,
    });
    const body = await (await GET()).json();
    expect(body.state).toBe("OFFERED");
    expect(body.grant.id).toBe("g1");
  });

  it("reports 'none' when the creator has no grant, so the strip shows the invite CTA", async () => {
    h.rpc.mockResolvedValueOnce({ data: [], error: null });
    const body = await (await GET()).json();
    expect(body.state).toBe("none");
    expect(body.grant).toBeNull();
  });

  it("narrows an unseen state to 'none' rather than leaking a string the UI has no branch for", async () => {
    h.rpc.mockResolvedValueOnce({ data: [{ id: "g1", state: "SOMETHING_NEW" }], error: null });
    expect((await (await GET()).json()).state).toBe("none");
  });
});

describe("POST /api/creator/elite", () => {
  beforeEach(() => {
    h.rpc.mockClear();
    h.rpc.mockResolvedValue({ data: {}, error: null });
    h.rateOk = true;
    h.subscription = null;
    h.order.length = 0;
    h.userId = "u1";
    vi.mocked(getCurrentUser).mockClear();
    vi.mocked(cancelSubscriptionAtCycleEnd).mockClear();
    vi.mocked(cancelSubscriptionAtCycleEnd).mockResolvedValue(true as any);
  });

  it("401s without a session", async () => {
    h.userId = null;
    expect((await POST(post({ action: "request" }))).status).toBe(401);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("400s an unknown action before the RPC", async () => {
    for (const action of [null, "REQUEST", 42, "grant"]) {
      expect((await POST(post({ action }))).status).toBe(400);
    }
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("429s when rate-limited, before the RPC", async () => {
    h.rateOk = false;
    expect((await POST(post({ action: "request" }))).status).toBe(429);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("submits a request, slicing the note so a huge body cannot bloat the row", async () => {
    h.rpc.mockResolvedValueOnce({ data: { ok: true, state: "REQUESTED" }, error: null });
    const res = await POST(post({ action: "request", note: "x".repeat(2000), userId: "someone-else" }));
    expect(res.status).toBe(201);
    expect(h.rpc).toHaveBeenCalledWith("submit_elite_request", {
      p_note: "x".repeat(500),
    });
    // The RPC takes no user id: it reads auth.uid(), so a client-supplied one
    // can never target another account.
    expect(JSON.stringify(h.rpc.mock.calls[0][1])).not.toContain("someone-else");
  });

  it("maps 'already have an open …' to 409 and 'only approved creators' to 403", async () => {
    h.rpc.mockResolvedValueOnce({ data: null, error: { message: "you already have an open Elite offer" } });
    const conflict = await POST(post({ action: "request" }));
    expect(conflict.status).toBe(409);
    expect((await conflict.json()).error.message).toMatch(/already have an open/i);

    h.rpc.mockResolvedValueOnce({ data: null, error: { message: "only approved creators may request Elite" } });
    const forbidden = await POST(post({ action: "request" }));
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).error.message).toMatch(/only approved creators/i);
  });

  it("requires a grant id for accept and decline", async () => {
    expect((await POST(post({ action: "accept" }))).status).toBe(400);
    expect((await POST(post({ action: "decline" }))).status).toBe(400);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("reads the providerRef BEFORE flipping the plan  -  the old sub id is unrecoverable afterwards", async () => {
    h.rpc.mockImplementation(async (name: string) => {
      h.order.push(`rpc:${name}`);
      return { data: { ok: true, status: "ACTIVE" }, error: null };
    });
    h.subscription = { providerRef: "sub_123" };

    const res = await POST(post({ action: "accept", id: "g1" }));
    expect(res.status).toBe(200);
    expect(h.rpc).toHaveBeenCalledWith("accept_elite_offer", { p_id: "g1" });
    expect(h.order.indexOf("get-subscription")).toBeLessThan(h.order.indexOf("rpc:accept_elite_offer"));
    expect(vi.mocked(cancelSubscriptionAtCycleEnd)).toHaveBeenCalledWith("sub_123", { immediate: true });
  });

  it("does not call Razorpay at all when the creator has no provider subscription", async () => {
    h.subscription = null;
    const body = await (await POST(post({ action: "accept", id: "g1" }))).json();
    expect(body.razorpayCancelled).toBeNull();
    expect(vi.mocked(cancelSubscriptionAtCycleEnd)).not.toHaveBeenCalled();
  });

  it("still returns 200 when the Razorpay cancel fails  -  a leaked sub must not undo the switch", async () => {
    h.subscription = { providerRef: "sub_123" };
    vi.mocked(cancelSubscriptionAtCycleEnd).mockResolvedValueOnce(false as any);
    const res = await POST(post({ action: "accept", id: "g1" }));
    expect(res.status).toBe(200);
    expect((await res.json()).razorpayCancelled).toBe(false);
  });

  it("maps a missing or expired offer to 404", async () => {
    h.rpc.mockResolvedValueOnce({ data: null, error: { message: "this offer has expired" } });
    expect((await POST(post({ action: "accept", id: "g1" }))).status).toBe(404);
  });

  it("declines an offer without touching the subscription", async () => {
    h.subscription = { providerRef: "sub_123" };
    const res = await POST(post({ action: "decline", id: "g1" }));
    expect(res.status).toBe(200);
    expect(h.rpc).toHaveBeenCalledWith("decline_elite_offer", { p_id: "g1" });
    expect(vi.mocked(cancelSubscriptionAtCycleEnd)).not.toHaveBeenCalled();
  });

  it("maps 'no Elite offer to decline' to 404", async () => {
    h.rpc.mockResolvedValueOnce({ data: null, error: { message: "no Elite offer to decline" } });
    expect((await POST(post({ action: "decline", id: "g1" }))).status).toBe(404);
  });
});
