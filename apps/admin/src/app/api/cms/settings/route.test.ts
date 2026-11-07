import { describe, expect, it, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";
import { PUT } from "./route";

const state = { upsertCalled: false };

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({ user: { id: "adm-1" } })),
}));

vi.mock("@/lib/audit", () => ({ logAdminAction: vi.fn(async () => {}) }));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    from: vi.fn(() => ({
      upsert: vi.fn(() => {
        state.upsertCalled = true;
        return {
          select: vi.fn(() => ({})),
        };
      }),
    })),
  })),
}));

function req(body: unknown): NextRequest {
  return { url: "http://localhost/api/cms/settings", json: async () => body } as unknown as NextRequest;
}

beforeEach(() => {
  state.upsertCalled = false;
});

describe("global settings PUT", () => {
  it("rejects the whole save when any entry is invalid — no silent drop", async () => {
    const res = await PUT(req({
      settings: {
        "site.name": "Getnayi",
        "Bad Key": "not allowed (uppercase/space)",
        "long.value": "x".repeat(5001),
        "num.value": 123,
      },
    }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(String(json.error)).toContain("Invalid settings");
    expect(String(json.error)).toContain("Bad Key");
    expect(String(json.error)).toContain("long.value");
    expect(state.upsertCalled).toBe(false);
  });

  it("accepts all-valid settings", async () => {
    const res = await PUT(req({ settings: { "site.name": "Getnayi", "contact.support_email": "a@b.c" } }));
    expect(res.status).toBe(200);
    expect(state.upsertCalled).toBe(true);
  });

  it("requires a settings object", async () => {
    const res = await PUT(req({ settings: [] }));
    expect(res.status).toBe(400);
    expect(state.upsertCalled).toBe(false);
  });
});
