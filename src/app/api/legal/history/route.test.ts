import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const h = vi.hoisted(() => ({
  getMyLegalHistory: vi.fn(async () => ({ history: [] as unknown[] })),
  rateOk: true,
}));

vi.mock("@/lib/session", () => ({ requireAuth: vi.fn(async () => ({ id: "u1" })) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({})) }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: vi.fn(async () => ({ ok: h.rateOk, retryAfterMs: 60_000 })),
  rateLimitForCaller: vi.fn(async () => ({ ok: h.rateOk, retryAfterMs: 60_000 })),
  rateLimitedResponse: (ms: number) => new Response("rate", { status: 429 }),
  ipKey: () => "ip",
}));
vi.mock("@/lib/legal", () => ({ getMyLegalHistory: h.getMyLegalHistory }));

import { GET } from "./route";

const req = (qs = "") => new NextRequest(`http://localhost/api/legal/history${qs}`);

describe("GET /api/legal/history", () => {
  beforeEach(() => {
    h.getMyLegalHistory.mockClear();
    h.rateOk = true;
  });

  it("401s without a session", async () => {
    const { requireAuth } = await import("@/lib/session");
    vi.mocked(requireAuth).mockRejectedValueOnce(new Error("Unauthorized"));
    expect((await GET(req())).status).toBe(401);
  });

  it("returns the history payload", async () => {
    h.getMyLegalHistory.mockResolvedValueOnce({
      history: [{ id: 1, type: "consent", purpose: "ANALYTICS", status: "DENIED", createdAt: "2026-11-09T00:00:00Z" }],
    } as never);
    const res = await GET(req());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.history).toHaveLength(1);
  });

  it("clamps limit/offset and forwards them", async () => {
    await GET(req("?limit=9999&offset=2"));
    expect(h.getMyLegalHistory).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ limit: 200, offset: 2 }));
  });

  it("429s when rate-limited", async () => {
    h.rateOk = false;
    expect((await GET(req())).status).toBe(429);
  });
});
