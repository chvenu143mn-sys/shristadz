import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  createVideo: vi.fn(async () => "g-new"),
  rpcArgs: null as Record<string, unknown> | null,
  uploadRow: null as { guid: string; status: string } | null,
}));

vi.mock("@/lib/session", () => ({
  getCurrentUser: async () => ({ id: "u1" }),
}));

vi.mock("@/lib/bunny", () => ({
  isStreamConfigured: () => true,
  createStreamVideo: mocks.createVideo,
  deleteStreamVideo: async () => true,
  streamUrls: (guid: string) => ({ hls: `https://cdn.example/${guid}/playlist.m3u8` }),
}));

vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "ip",
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: () => new Response("limited", { status: 429 }),
  UPLOAD: { limit: 5, windowMs: 3600000 },
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => {
      if (table === "Video") {
        return {
          select: () => ({ eq: () => ({ gte: async () => ({ count: 0, error: null }) }) }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: mocks.uploadRow, error: null }),
            }),
          }),
        }),
      };
    },
    rpc: async (_fn: string, args: Record<string, unknown>) => {
      mocks.rpcArgs = args;
      return { data: true, error: null };
    },
  }),
}));

function post(body: Record<string, unknown>) {
  return POST(
    new Request("http://localhost/api/videos/create-upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );
}

const base = { title: "t", fileType: "video/mp4", fileSize: 100 };

describe("POST /api/videos/create-upload idempotency", () => {
  beforeEach(() => {
    mocks.createVideo.mockClear();
    mocks.rpcArgs = null;
    mocks.uploadRow = null;
  });

  it("replays an existing pending key without minting a new video", async () => {
    mocks.uploadRow = { guid: "g-old", status: "pending" };
    const res = await post({ ...base, idempotencyKey: "testkey-01" });
    expect(res.status).toBe(200);
    expect((await res.json()).data.guid).toBe("g-old");
    expect(mocks.createVideo).not.toHaveBeenCalled();
  });

  it("rejects a malformed idempotency key", async () => {
    const res = await post({ ...base, idempotencyKey: "!!!" });
    expect(res.status).toBe(400);
  });

  it("forwards a fresh key to the bind RPC", async () => {
    const res = await post({ ...base, idempotencyKey: "testkey-02" });
    expect(res.status).toBe(200);
    expect((await res.json()).data.guid).toBe("g-new");
    expect(mocks.rpcArgs?.p_idempotency_key).toBe("testkey-02");
  });

  it("rejects a missing fileType", async () => {
    const res = await post({ title: "t", fileSize: 100 });
    expect(res.status).toBe(400);
  });

  it("rejects a missing fileSize", async () => {
    const res = await post({ title: "t", fileType: "video/mp4" });
    expect(res.status).toBe(400);
  });

  it("rejects an unsupported fileType", async () => {
    const res = await post({ title: "t", fileType: "application/pdf", fileSize: 100 });
    expect(res.status).toBe(400);
  });

  it("rejects a non-numeric fileSize", async () => {
    const res = await post({ title: "t", fileType: "video/mp4", fileSize: "100" });
    expect(res.status).toBe(400);
  });
});
