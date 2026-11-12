import { describe, expect, it, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";
import { POST, DELETE } from "./route";

const state = {
  identities: [] as Array<{ provider: string; identity_id: string; identity_data?: { email?: string } }>,
  linkError: null as null | { message: string },
  unlinkError: null as null | { message: string },
};

const createAuthMock = () => ({
  auth: {
    getUser: vi.fn(async () => ({ data: { user: { identities: state.identities } } })),
    linkIdentity: vi.fn(async () => ({ data: null, error: state.linkError })),
    unlinkIdentity: vi.fn(async () => ({ data: null, error: state.unlinkError })),
  },
});

vi.mock("@/lib/session", () => ({
  requireAuth: vi.fn(async () => ({ id: "u1", email: "a@b.c" })),
}));

vi.mock("@/lib/rate-limit", () => ({
  ipKey: vi.fn(() => "ip"),
  rateLimit: vi.fn(async () => ({ ok: true })),
  rateLimitedResponse: vi.fn(),
}));

vi.mock("@/lib/security-log", () => ({ logSecurityEvent: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => createAuthMock()) }));

function req(body?: unknown): NextRequest {
  return { json: async () => body ?? {} } as unknown as NextRequest;
}

beforeEach(() => {
  state.identities = [];
  state.linkError = null;
  state.unlinkError = null;
});

describe("linked-accounts error sanitization", () => {
  it("POST returns friendly message instead of raw provider error", async () => {
    state.linkError = { message: "provider_error: something technical detail" };
    const res = await POST(req({ provider: "google" }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe("Could not link this account. Try again.");
    expect(json.error).not.toContain("provider_error");
  });

  it("DELETE returns friendly message instead of raw Auth error", async () => {
    state.identities = [
      { provider: "email", identity_id: "e1", identity_data: { email: "a@b.c" } },
      { provider: "google", identity_id: "g1", identity_data: { email: "a@b.c" } },
    ];
    state.unlinkError = { message: "unlink failed: technical detail" };
    const res = await DELETE(req({ provider: "google" }));
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.error).toBe("Could not unlink this account. Try again.");
    expect(json.error).not.toContain("technical detail");
  });
});
