import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";
import { POST } from "./route";

const mocks = {
  profileComplete: true,
  planRow: { id: "b1", plan: "PRO", planStatus: "ACTIVE" } as {
    id: string;
    plan: string;
    planStatus: string;
  },
  reserveResult: "slot_1" as string | null,
  insertResult: { id: "d1", status: "PENDING_REVIEW" },
  insertError: null as null | { message: string },
};

vi.mock("@/lib/session", () => ({
  getCurrentUser: vi.fn(async () => ({
    id: "b1",
    email: "brand@test.com",
    name: "Test Brand",
    username: "testbrand",
    image: null,
    isVerified: true,
    role: "BRAND",
    isAdmin: false,
  })),
  requireAuth: vi.fn(async () => ({
    id: "b1",
    email: "brand@test.com",
    name: "Test Brand",
    username: "testbrand",
    image: null,
    isVerified: true,
    role: "ADMIN",
    isAdmin: true,
  })),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    rpc: vi.fn(async (name: string) => {
      if (name === "brand_profile_complete") {
        return { data: mocks.profileComplete, error: null };
      }
      return { data: null, error: null };
    }),
    from: vi.fn(() => ({
      insert: vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn(async () => ({
            data: mocks.insertError ? null : mocks.insertResult,
            error: mocks.insertError,
          })),
        })),
      })),
    })),
  })),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(async () => ({ data: mocks.planRow, error: null })),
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

vi.mock("@/lib/entitlements", () => ({
  reserveDealSlot: vi.fn(async () => mocks.reserveResult),
  releaseDealSlot: vi.fn(async () => {}),
}));

vi.mock("@/lib/deals", () => ({
  validateDealInput: vi.fn((body: any) => ({ ok: true, value: body })),
}));

function dealRequest(): NextRequest {
  return new Request("http://localhost/api/deals/new", {
    method: "POST",
    body: JSON.stringify({
      title: "Deal title for the gate",
      url: "https://www.amazon.in/dp/B0GATETEST",
    }),
    headers: { "content-type": "application/json" },
  }) as unknown as NextRequest;
}

describe("POST /api/deals/new  -  Deal quota + BrandProfile gate (SP1 §14)", () => {
  beforeEach(() => {
    mocks.profileComplete = true;
    mocks.planRow = { id: "b1", plan: "PRO", planStatus: "ACTIVE" };
    mocks.reserveResult = "slot_1";
    mocks.insertResult = { id: "d1", status: "PENDING_REVIEW" };
    mocks.insertError = null;
    vi.clearAllMocks();
  });

  it("403s BRAND_PROFILE_INCOMPLETE when the brand has no complete profile", async () => {
    mocks.profileComplete = false;

    const res = await POST(dealRequest());
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("BRAND_PROFILE_INCOMPLETE");
  });

  it("403s DEAL_PLAN_REQUIRED when the brand is on FREE (dealLimit 0)", async () => {
    mocks.planRow = { id: "b1", plan: "FREE", planStatus: "NONE" };

    const res = await POST(dealRequest());
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("DEAL_PLAN_REQUIRED");
    expect(body.error).toMatch(/Deal posting requires an active subscription/);
    // the plan gate fires BEFORE a category slot is consumed.
    const { reserveDealSlot } = await import("@/lib/entitlements");
    expect(vi.mocked(reserveDealSlot)).not.toHaveBeenCalled();
  });

  it("403s DEAL_LIMIT_REACHED when quota is exhausted", async () => {
    mocks.reserveResult = null;

    const res = await POST(dealRequest());
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("DEAL_LIMIT_REACHED");
    expect(body.error).toMatch(/reached your deal limit/);
  });

  it("creates PENDING_REVIEW deal when profile complete and quota available", async () => {
    const res = await POST(dealRequest());
    expect(res.status).toBe(201);
    const { reserveDealSlot } = await import("@/lib/entitlements");
    // default category slug applies when the body carries none
    expect(vi.mocked(reserveDealSlot)).toHaveBeenCalledWith("b1", "main");
  });

  it("releases the reserved slot when the deal insert fails", async () => {
    mocks.insertError = { message: "insert failed" };

    const res = await POST(dealRequest());
    expect(res.status).toBe(500);
    const { releaseDealSlot } = await import("@/lib/entitlements");
    expect(vi.mocked(releaseDealSlot)).toHaveBeenCalledWith("b1", "main");
  });

  it("403s non-admin before any profile query", async () => {
    const { requireAuth } = await import("@/lib/session");
    vi.mocked(requireAuth).mockImplementationOnce(async () => ({
      id: "u1",
      email: "user@test.com",
      name: "Test User",
      username: "testuser",
      image: null,
      isVerified: true,
      role: "USER",
      isAdmin: false,
    }));

    const res = await POST(dealRequest());
    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatch(/Only admins can post deals right now/);
  });
});