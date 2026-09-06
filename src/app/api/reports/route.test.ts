import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";
import { POST } from "./route";

const insert = vi.fn();
const maybeSingle = vi.fn();

// Chainable stub for the duplicate-report lookup:
// from().select().eq().eq().eq().gte().maybeSingle()
const chain: Record<string, unknown> = {};
chain.eq = vi.fn(() => chain);
chain.gte = vi.fn(() => chain);
chain.maybeSingle = maybeSingle;
const select = vi.fn(() => chain);

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({ from: () => ({ insert, select }) }),
}));
vi.mock("@/lib/session", () => ({ requireAuth: async () => ({ id: "u1" }) }));
vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "ip",
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: () => new Response("limited", { status: 429 }),
  REPORT: { windowMs: 60_000 },
}));

describe("POST /api/reports", () => {
  beforeEach(() => {
    insert.mockReset();
    maybeSingle.mockReset();
    // Default: no existing report (no duplicate)
    maybeSingle.mockResolvedValue({ data: null });
  });

  it("accepts productId reports", async () => {
    insert.mockResolvedValue({ error: null });
    const res = await POST(new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ productId: "p1", reason: "INAPPROPRIATE", description: "x" }),
    }) as NextRequest);
    expect(res.status).toBe(200);
    expect(insert.mock.calls[0][0]).toMatchObject({ productId: "p1", reporterId: "u1" });
  });

  it("rejects when neither id present", async () => {
    const res = await POST(new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reason: "INAPPROPRIATE" }),
    }) as NextRequest);
    expect(res.status).toBe(400);
  });

  it("still accepts videoId reports (existing behavior)", async () => {
    insert.mockResolvedValue({ error: null });
    const res = await POST(new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ videoId: "v1", reason: "SPAM" }),
    }) as NextRequest);
    expect(res.status).toBe(200);
    expect(insert.mock.calls[0][0]).toMatchObject({ videoId: "v1", reporterId: "u1" });
  });

  it("rejects duplicate reports with 409", async () => {
    maybeSingle.mockResolvedValue({ data: { id: "existing-report" } });
    const res = await POST(new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ videoId: "v1", reason: "SPAM" }),
    }) as NextRequest);
    expect(res.status).toBe(409);
    expect(insert).not.toHaveBeenCalled();
  });
});
