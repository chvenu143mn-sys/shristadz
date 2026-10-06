import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
  insert: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireAuth: vi.fn(async () => ({ id: "b1", role: "BRAND" })),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    rpc: h.rpc,
    from: vi.fn(() => ({
      insert: h.insert.mockImplementation(() => ({
        select: vi.fn(() => ({
          single: vi.fn(async () => ({ data: { id: "d1", status: "PENDING_REVIEW" }, error: null })),
        })),
      })),
    })),
  })),
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: vi.fn(async () => ({ ok: true, retryAfterMs: 60_000 })),
  rateLimitedResponse: (_ms: number) => new Response("rate", { status: 429 }),
  ipKey: () => "ip",
  DEAL_POST: { limit: 10, windowMs: 3_600_000 },
}));

import { POST } from "./route";
import { requireAuth } from "@/lib/session";

const rpcMock = h.rpc;
const insertMock = h.insert;

function dealRequest(): NextRequest {
  return new Request("http://localhost/api/deals/new", {
    method: "POST",
    body: JSON.stringify({
      title: "Deal title for the gate",
      url: "https://www.amazon.in/dp/B0GATETEST",
    }),
    headers: { "content-type": "application/json" },
  }) as NextRequest;
}

describe("POST /api/deals/new — BrandProfile completion gate (SP1 §14)", () => {
  beforeEach(() => {
    rpcMock.mockReset();
    rpcMock.mockResolvedValue({ data: true, error: null });
    insertMock.mockClear();
    vi.mocked(requireAuth).mockClear();
    vi.mocked(requireAuth).mockResolvedValue({ id: "b1", role: "BRAND" } as any);
  });

  it("403s BRAND_PROFILE_INCOMPLETE when the brand has no complete profile", async () => {
    rpcMock.mockResolvedValueOnce({ data: false, error: null });
    const res = await POST(dealRequest());
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("BRAND_PROFILE_INCOMPLETE");
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("inserts PENDING_REVIEW when the profile is complete", async () => {
    rpcMock.mockResolvedValueOnce({ data: true, error: null });
    expect((await POST(dealRequest())).status).toBe(201);
    expect(insertMock).toHaveBeenCalledTimes(1);
    expect(insertMock.mock.calls[0][0]).toMatchObject({
      "brandId": "b1",
      "createdBy": "b1",
      status: "PENDING_REVIEW",
    });
  });

  it("403s non-BRAND before any profile query", async () => {
    vi.mocked(requireAuth).mockResolvedValueOnce({ id: "u1", role: "USER" } as any);
    const res = await POST(dealRequest());
    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatch(/Only brand accounts/);
    expect(rpcMock).not.toHaveBeenCalled();
    expect(insertMock).not.toHaveBeenCalled();
  });
});
