import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { NextRequest } from "next/server";

const h = vi.hoisted(() => ({
  rpcCalls: [] as Array<{ name: string; args: unknown }>,
  rpcError: null as null | { message: string },
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: async (name: string, args: unknown) => {
      h.rpcCalls.push({ name, args });
      if (h.rpcError) return { data: null, error: h.rpcError };
      return { data: 1, error: null };
    },
  }),
}));

vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "127.0.0.1",
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: () => new Response(null, { status: 429 }),
  consumeMany: async () => [{ ok: true }],
}));

import { POST } from "./route";

function req() {
  const validId = "123e4567-e89b-12d3-a456-426614174000";
  const headersMap: Record<string, string> = {
    origin: "http://localhost",
    referer: "http://localhost/feed",
    host: "localhost",
    "content-type": "application/json",
  };
  return {
    headers: {
      get: (name: string) => headersMap[name.toLowerCase()] ?? null,
    },
    json: async () => ({
      events: [{ type: "view", targetId: validId, at: Date.now() }],
    }),
  } as unknown as NextRequest;
}

describe("POST /api/events/batch  -  RPC failures are logged, never silent", () => {
  let consoleSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    h.rpcCalls.length = 0;
    h.rpcError = null;
    consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  it("still returns 204 but logs when record_events_batch_trusted fails", async () => {
    h.rpcError = { message: 'function "record_events_batch_trusted" does not exist' };
    const res = await POST(req());
    expect(res.status).toBe(204);
    expect(consoleSpy).toHaveBeenCalled();
    const logged = consoleSpy.mock.calls.map((c) => String(c[0]) + " " + String(c[1] ?? ""));
    expect(logged.join(" ")).toMatch(/record_events_batch_trusted|events\/batch/i);
  });
});
