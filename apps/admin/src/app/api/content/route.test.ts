import { describe, expect, it, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";
import { PUT } from "./route";

const state = {
  upsertData: null as unknown,
  upsertError: null as null | { message: string },
  updateError: null as null | { message: string },
  updateCalled: false,
};

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({ user: { id: "adm-1" } })),
}));

vi.mock("@/lib/audit", () => ({ logAdminAction: vi.fn(async () => {}) }));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    from: vi.fn(() => ({
      upsert: vi.fn(() => ({
        select: vi.fn(() => ({
          maybeSingle: vi.fn(async () =>
            state.upsertData !== null
              ? { data: state.upsertData, error: state.upsertError }
              : { data: null, error: state.upsertError }
          ),
        })),
      })),
      update: vi.fn((patch) => ({
        eq: vi.fn(() => {
          state.updateCalled = true;
          return {
            select: vi.fn(() => ({
              single: vi.fn(async () =>
                state.updateError
                  ? { data: null, error: state.updateError }
                  : { data: { id: "entry-1", ...patch }, error: null }
              ),
            })),
          };
        }),
      })),
    })),
  })),
}));

function req(body: unknown): NextRequest {
  return { url: "http://localhost/api/content", json: async () => body } as unknown as NextRequest;
}

beforeEach(() => {
  state.upsertData = null;
  state.upsertError = null;
  state.updateError = null;
  state.updateCalled = false;
});

describe("content PUT", () => {
  it("creates a new entry when the key is free", async () => {
    state.upsertData = { id: "e1", key: "new.key", content_type: "text", draft_value: "hi", published_value: "", description: null, page_id: null, updated_at: new Date().toISOString() };
    const res = await PUT(req({ key: "new.key", value: "hi" }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.entry.id).toBe("e1");
    expect(state.updateCalled).toBe(false);
  });

  it("returns 409 when creating a key that already exists", async () => {
    state.upsertData = null;
    const res = await PUT(req({ key: "existing.key", value: "hi" }));
    expect(res.status).toBe(409);
    const json = await res.json();
    expect(String(json.error)).toContain("already exists");
  });

  it("updates by id when an id is supplied", async () => {
    const res = await PUT(req({ id: "entry-1", key: "existing.key", value: "edited" }));
    expect(res.status).toBe(200);
    expect(state.updateCalled).toBe(true);
    const json = await res.json();
    expect(json.entry.draft_value).toBe("edited");
  });
});
