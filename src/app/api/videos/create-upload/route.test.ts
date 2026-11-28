import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  videoLimit: 4,
  createVideo: vi.fn(async () => "g-new"),
  deleteVideo: vi.fn(async () => true),
  rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  rpcError: null as { message: string } | null,
  sessionReply: null as unknown,
  uploadRow: null as { guid: string; status: string } | null,
  gate: { ok: true, remaining: 3 } as
    | { ok: true; remaining: number }
    | { ok: false; code: string; message: string },
  allowanceQueue: [] as unknown[],
  allowanceCalls: 0,
  detail: { monthly: { used: 4, limit: 4, remaining: 0 } },
}));

vi.mock("@/lib/session", () => ({
  getCurrentUser: async () => mocks.user,
}));

vi.mock("@/lib/entitlements", () => ({
  getSubscription: async () => ({ id: "sub" }),
  entitlementsFor: () => ({ videoLimit: mocks.videoLimit }),
  gateVideoUpload: async () => mocks.gate,
  resolveUploadAllowance: async () => {
    mocks.allowanceCalls += 1;
    if (mocks.allowanceQueue.length > 0) return mocks.allowanceQueue.shift() ?? null;
    return null;
  },
}));

vi.mock("@/lib/bunny", () => ({
  isStreamConfigured: () => true,
  createStreamVideo: (...args: unknown[]) => mocks.createVideo(...(args as [])),
  deleteStreamVideo: (...args: unknown[]) => mocks.deleteVideo(...(args as [])),
  streamUrls: (guid: string) => ({
    hls: `https://cdn.example/${guid}/playlist.m3u8`,
    thumbnail: `https://cdn.example/${guid}/thumbnail.jpg`,
    preview: `https://cdn.example/${guid}/preview.webp`,
    iframe: `https://iframe.example/${guid}`,
  }),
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
      if (table !== "VideoUpload") throw new Error(`unexpected table ${table}`);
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
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: async (fn: string, args: Record<string, unknown>) => {
      mocks.rpcCalls.push({ fn, args });
      if (mocks.rpcError) return { data: null, error: mocks.rpcError };
      return { data: mocks.sessionReply, error: null };
    },
  }),
}));

function post(body: Record<string, unknown>) {
  return POST(
    new Request("http://localhost/api/videos/create-upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

const base = { title: "t", fileType: "video/mp4", fileSize: 100 };

const HOLD_ALLOWANCE = {
  reason: "UPLOAD_HOLD",
  holdEndsAt: "2027-01-15T00:00:00.000Z",
  monthly: { used: 0, limit: 4, remaining: 4 },
  daily: { used: 0, limit: 20, remaining: 20 },
  liveStrikes: 3,
  autoPublishEligible: false,
  approvalsSinceStrike: 0,
  hold: {
    startsAt: "2026-12-01T00:00:00.000Z",
    endsAt: "2027-01-15T00:00:00.000Z",
    source: "STRIKE_THRESHOLD",
    reason: "hold",
  },
};

beforeEach(() => {
  mocks.user = { id: "u1" };
  mocks.videoLimit = 4;
  mocks.createVideo.mockReset();
  mocks.createVideo.mockResolvedValue("g-new");
  mocks.deleteVideo.mockReset();
  mocks.deleteVideo.mockResolvedValue(true);
  mocks.rpcCalls = [];
  mocks.rpcError = null;
  mocks.sessionReply = { ok: true };
  mocks.uploadRow = null;
  mocks.gate = { ok: true, remaining: 3 };
  mocks.allowanceQueue = [];
  mocks.allowanceCalls = 0;
});

describe("POST /api/videos/create-upload — allowance pre-check", () => {
  it("401s without a session", async () => {
    mocks.user = null;
    const res = await post(base);
    expect(res.status).toBe(401);
  });

  it("403s a held creator before minting anything on Bunny", async () => {
    mocks.allowanceQueue = [HOLD_ALLOWANCE];

    const res = await post(base);

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("UPLOAD_HOLD");
    expect(body.error.message).toContain("paused until");
    expect(mocks.createVideo).not.toHaveBeenCalled();
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  it("429s an exhausted monthly quota before minting anything", async () => {
    mocks.allowanceQueue = [
      { ...HOLD_ALLOWANCE, reason: "PLAN_QUOTA_EXHAUSTED", hold: null, holdEndsAt: null },
    ];

    const res = await post(base);

    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe("PLAN_QUOTA_EXHAUSTED");
    expect(mocks.createVideo).not.toHaveBeenCalled();
  });

  it("proceeds when the allowance RPC has no opinion", async () => {
    const res = await post(base);

    expect(res.status).toBe(200);
    expect(mocks.allowanceCalls).toBe(1);
    expect(mocks.createVideo).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/videos/create-upload — entitlement gate", () => {
  it("403s an unapproved creator and never mints a Bunny video", async () => {
    mocks.gate = {
      ok: false,
      code: "CREATOR_APPROVAL_REQUIRED",
      message: "Only approved creators can upload.",
    };

    const res = await post(base);

    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("CREATOR_APPROVAL_REQUIRED");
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
});

describe("POST /api/videos/create-upload — session bind", () => {
  it("binds the session with server-derived ids and the two limits", async () => {
    mocks.videoLimit = 20;

    const res = await post({ ...base, userId: "attacker" });

    expect(res.status).toBe(200);
    expect(mocks.rpcCalls).toHaveLength(1);
    const [{ fn, args }] = mocks.rpcCalls;
    expect(fn).toBe("create_upload_session");
    expect(args).toEqual({
      p_user_id: "u1",
      p_guid: "g-new",
      p_idempotency_key: null,
      p_plan_limit: 20,
      p_daily_limit: 20,
    });
  });

  it("deletes the minted video when the bind refuses, and maps the reason", async () => {
    mocks.allowanceQueue = [null, { ...HOLD_ALLOWANCE, reason: "PLAN_QUOTA_EXHAUSTED", hold: null, holdEndsAt: null }];
    mocks.sessionReply = { ok: false, reason: "PLAN_QUOTA_EXHAUSTED" };

    const res = await post(base);

    expect(res.status).toBe(429);
    expect(mocks.deleteVideo).toHaveBeenCalledWith("g-new");
    expect((await res.json()).error.code).toBe("PLAN_QUOTA_EXHAUSTED");
    expect(mocks.allowanceCalls).toBe(2);
  });

  it("500s a refusal it cannot explain, without inventing a message", async () => {
    mocks.allowanceQueue = [null, null];
    mocks.sessionReply = { ok: false, reason: "DAILY_LIMIT_REACHED" };

    const res = await post(base);

    expect(res.status).toBe(500);
    expect(mocks.deleteVideo).toHaveBeenCalledTimes(1);
  });

  it("500s an unreadable session reply", async () => {
    mocks.sessionReply = { ok: false };
    mocks.rpcError = { message: "constraint violated" };

    const res = await post(base);

    expect(res.status).toBe(500);
    expect(mocks.deleteVideo).toHaveBeenCalledTimes(1);
  });

  it("surfaces replayed on a replayed bind", async () => {
    mocks.sessionReply = { ok: true, replayed: true };

    const res = await post(base);

    expect(res.status).toBe(200);
    expect((await res.json()).data.replayed).toBe(true);
  });

  it("500s and binds nothing when Bunny minting throws", async () => {
    mocks.createVideo.mockRejectedValueOnce(new Error("bunny down"));

    const res = await post(base);

    expect(res.status).toBe(500);
    expect(mocks.rpcCalls).toHaveLength(0);
  });
});

describe("POST /api/videos/create-upload — idempotency", () => {
  it("replays an existing pending key without minting a new video", async () => {
    mocks.uploadRow = { guid: "g-old", status: "pending" };

    const res = await post({ ...base, idempotencyKey: "testkey-01" });

    expect(res.status).toBe(200);
    expect((await res.json()).data.guid).toBe("g-old");
    expect(mocks.createVideo).not.toHaveBeenCalled();
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  it("409s a key that was already published", async () => {
    mocks.uploadRow = { guid: "g-old", status: "used" };

    const res = await post({ ...base, idempotencyKey: "testkey-02" });

    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("UPLOAD_ALREADY_PUBLISHED");
  });

  it("rejects a malformed idempotency key", async () => {
    const res = await post({ ...base, idempotencyKey: "!!!" });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/videos/create-upload — input validation", () => {
  it("rejects a missing fileType", async () => {
    expect((await post({ title: "t", fileSize: 100 })).status).toBe(400);
  });

  it("rejects a missing fileSize", async () => {
    expect((await post({ title: "t", fileType: "video/mp4" })).status).toBe(400);
  });

  it("rejects an unsupported fileType", async () => {
    expect((await post({ title: "t", fileType: "application/pdf", fileSize: 100 })).status).toBe(400);
  });

  it("rejects a non-numeric fileSize", async () => {
    expect((await post({ title: "t", fileType: "video/mp4", fileSize: "100" })).status).toBe(400);
  });
});
