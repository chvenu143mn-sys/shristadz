import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const h = vi.hoisted(() => ({
  rpc: vi.fn(async () => ({ data: { ok: true }, error: null })),
  rateOk: true,
}));

vi.mock("@/lib/session", () => ({ requireAuth: vi.fn(async () => ({ id: "u1" })) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({ rpc: h.rpc })) }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: vi.fn(async () => ({ ok: h.rateOk, retryAfterMs: 60_000 })),
  rateLimitForCaller: vi.fn(async () => ({ ok: h.rateOk, retryAfterMs: 60_000 })),
  rateLimitedResponse: (ms: number) => new Response("rate", { status: 429 }),
  ipKey: () => "ip",
}));
vi.mock("@/lib/legal-status-cache", () => ({ invalidateStatusCache: vi.fn() }));

import { POST } from "./route";

const req = (body: unknown) =>
  new NextRequest("http://localhost/api/legal/consent", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });

describe("POST /api/legal/consent", () => {
  beforeEach(() => {
    h.rpc.mockClear();
    h.rateOk = true;
    h.rpc.mockResolvedValue({ data: { ok: true }, error: null });
  });

  it("forwards grant to grant_consent", async () => {
    const res = await POST(req({ purpose: "ANALYTICS", action: "grant" }));
    expect(res.status).toBe(200);
    expect(h.rpc).toHaveBeenCalledWith("grant_consent", expect.objectContaining({ p_purpose: "ANALYTICS" }));
  });

  it("forwards withdraw to withdraw_consent", async () => {
    const res = await POST(req({ purpose: "ANALYTICS", action: "withdraw" }));
    expect(res.status).toBe(200);
    expect(h.rpc).toHaveBeenCalledWith("withdraw_consent", expect.objectContaining({ p_purpose: "ANALYTICS" }));
  });

  it("forwards deny to deny_consent", async () => {
    const res = await POST(req({ purpose: "ANALYTICS", action: "deny" }));
    expect(res.status).toBe(200);
    expect(h.rpc).toHaveBeenCalledWith("deny_consent", expect.objectContaining({ p_purpose: "ANALYTICS" }));
  });

  it("400s on an unknown action", async () => {
    const res = await POST(req({ purpose: "ANALYTICS", action: "reset" }));
    expect(res.status).toBe(400);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("400s on an invalid purpose", async () => {
    const res = await POST(req({ purpose: "SPAM", action: "deny" }));
    expect(res.status).toBe(400);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("401s without a session", async () => {
    const { requireAuth } = await import("@/lib/session");
    vi.mocked(requireAuth).mockRejectedValueOnce(new Error("Unauthorized"));
    const res = await POST(req({ purpose: "ANALYTICS", action: "deny" }));
    expect(res.status).toBe(401);
  });
});
