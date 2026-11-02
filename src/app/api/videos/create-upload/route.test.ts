import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  createVideo: vi.fn(async () => "g-new"),
  rpcArgs: null as Record<string, unknown> | null,
  uploadRow: null as { guid: string; status: string } | null,
  gate: { ok: true, remaining: 3 } as
    | { ok: true; remaining: number }
    | { ok: false; code: string; message: string },
  released: 0,
  bindOk: true,
  todayUploads: 0,
}));

vi.mock("@/lib/session", () => ({
  getCurrentUser: async () => ({ id: "u1" }),
}));

vi.mock("@/lib/entitlements", () => ({
  gateVideoUpload: async () => mocks.gate,
  releaseVideoUpload: async () => {
    mocks.released += 1;
  },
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
    // VideoUpload is the only table this route touches. It is read two ways:
    // the idempotency lookup (.eq().eq().maybeSingle()) and the daily-cap count
    // (.eq().gte()).
    from: (table: string) => {
      if (table !== "VideoUpload") throw new Error(`unexpected table ${table}`);
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: mocks.uploadRow, error: null }),
            }),
            gte: async () => ({ count: mocks.todayUploads, error: null }),
          }),
        }),
      };
    },
    rpc: async (_fn: string, args: Record<string, unknown>) => {
      mocks.rpcArgs = args;
      return { data: mocks.bindOk, error: null };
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
    mocks.gate = { ok: true, remaining: 3 };
    mocks.released = 0;
    mocks.bindOk = true;
    mocks.todayUploads = 0;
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

describe("POST /api/videos/create-upload entitlement gate", () => {
  beforeEach(() => {
    mocks.createVideo.mockClear();
    mocks.rpcArgs = null;
    mocks.uploadRow = null;
    mocks.gate = { ok: true, remaining: 3 };
    mocks.released = 0;
    mocks.bindOk = true;
    mocks.todayUploads = 0;
  });

  it("429s once today's VideoUpload sessions hit the cap, before spending on Bunny", async () => {
    // Regression (BUG-018): the cap counted published Video rows, which are
    // only written by a later publish request  -  so the effective limit was 21
    // and an abandoned-upload streak never counted at all.
    mocks.todayUploads = 20;
    const res = await post(base);
    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe("DAILY_UPLOAD_LIMIT");
    expect(mocks.createVideo).not.toHaveBeenCalled();
  });

  it("still allows the last slot below the cap", async () => {
    mocks.todayUploads = 19;
    const res = await post(base);
    expect(res.status).toBe(200);
  });

  it("403s an unapproved creator and never mints a Bunny video", async () => {
    mocks.gate = {
      ok: false,
      code: "CREATOR_APPROVAL_REQUIRED",
      message: "Only approved creators can upload.",
    };
    const res = await post(base);
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("CREATOR_APPROVAL_REQUIRED");
    // Critical: quota/approval is checked BEFORE any Bunny spend.
    expect(mocks.createVideo).not.toHaveBeenCalled();
  });

  it("429s when the plan quota is exhausted, before spending on Bunny", async () => {
    mocks.gate = {
      ok: false,
      code: "UPLOAD_LIMIT_REACHED",
      message: "You have used all 4 uploads for this month.",
    };
    const res = await post(base);
    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe("UPLOAD_LIMIT_REACHED");
    expect(mocks.createVideo).not.toHaveBeenCalled();
  });

  it("releases the reserved slot when the session bind fails", async () => {
    mocks.bindOk = false;
    const res = await post(base);
    expect(res.status).toBe(429);
    expect(mocks.released).toBe(1);
  });

  it("releases the reserved slot when Bunny video creation throws", async () => {
    mocks.createVideo.mockRejectedValueOnce(new Error("bunny down"));
    const res = await post(base);
    expect(res.status).toBe(500);
    expect(mocks.released).toBe(1);
  });

  it("does not release the slot on a successful upload", async () => {
    const res = await post(base);
    expect(res.status).toBe(200);
    expect(mocks.released).toBe(0);
  });
});
