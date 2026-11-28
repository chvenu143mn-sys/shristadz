import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { POST } from "./route";

const mocks = vi.hoisted(() => {
  const state = {
    events: [] as string[],
    videoUpdates: [] as Array<Record<string, unknown>>,
    autoPublishReply: null as unknown,
    autoPublishThrows: false,
    riskThrows: false,
    publishRpc: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  };
  return { state };
});

vi.mock("@/lib/session", () => ({
  getCurrentUser: async () => ({ id: "u1" }),
}));

vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "ip",
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: () => new Response("limited", { status: 429 }),
  PUBLISH: { limit: 10, windowMs: 60000 },
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => {
      if (table !== "VideoUpload") throw new Error(`unexpected table ${table}`);
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { guid: "aaaaaaaa-bbbb", status: "pending" },
                  error: null,
                }),
              }),
            }),
          }),
        }),
      };
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      mocks.state.publishRpc.push({ fn, args });
      if (fn === "publish_video") return { data: { id: "v-1" }, error: null };
      return { data: null, error: null };
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table !== "Video") throw new Error(`unexpected table ${table}`);
      const q: Record<string, unknown> = {};
      q.update = (payload: Record<string, unknown>) => {
        mocks.state.events.push("fingerprint");
        mocks.state.videoUpdates.push(payload);
        return q;
      };
      q.eq = () => q;
      q.then = (onF: (value: unknown) => unknown, onR?: (reason: unknown) => unknown) =>
        Promise.resolve({ data: null, error: null }).then(onF, onR);
      return q;
    },
    rpc: async (fn: string) => {
      mocks.state.events.push(`auto:${fn}`);
      if (mocks.state.autoPublishThrows) throw new Error("auto publish down");
      return { data: mocks.state.autoPublishReply, error: null };
    },
  }),
}));

vi.mock("@/lib/bunny", () => ({
  uploadStorageFile: async () => "https://cdn.example/cover.png",
  deleteStorageFile: async () => true,
  streamUrls: (guid: string) => ({
    hls: `https://cdn.example/${guid}/playlist.m3u8`,
    thumbnail: `https://cdn.example/${guid}/thumbnail.jpg`,
    preview: `https://cdn.example/${guid}/preview.webp`,
    iframe: `https://iframe.example/${guid}`,
  }),
}));

vi.mock("@/lib/entitlements", () => ({
  creatorApprovalRequired: async () => false,
  isApprovedCreator: async () => true,
  releaseVideoUpload: async () => {},
}));

vi.mock("@/lib/moderation-risk-apply", () => ({
  applyInitialRiskAssessment: async () => {
    mocks.state.events.push("risk");
    if (mocks.state.riskThrows) throw new Error("scoring down");
    return { score: 0 };
  },
}));

vi.mock("@/lib/legal", () => ({
  recordCommercialDisclosure: async () => {},
}));

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

function fakeCover(bytes: Uint8Array): File {
  // The DOM lib types BlobPart as ArrayBuffer-backed; a fresh literal is one.
  return new File([bytes.buffer as ArrayBuffer], "cover.png", { type: "image/png" });
}

function post(cover?: File) {
  const form = new FormData();
  form.set("guid", "aaaaaaaa-bbbb");
  form.set("caption", "Great lamp review");
  form.set("category", "home");
  form.set("productTitle", "Lamp");
  form.set("productUrl", "https://www.amazon.in/dp/B0TEST");
  if (cover) form.set("cover", cover);

  const request = {
    headers: new Headers(),
    formData: async () => form,
  } as unknown as Request;

  return POST(request);
}

beforeEach(() => {
  mocks.state.events = [];
  mocks.state.videoUpdates = [];
  mocks.state.autoPublishReply = { published: true };
  mocks.state.autoPublishThrows = false;
  mocks.state.riskThrows = false;
  mocks.state.publishRpc = [];
});

describe("POST /api/videos — auto publish", () => {
  it("scores the video, then asks for auto publish, and still answers 201", async () => {
    const res = await post();

    expect(res.status).toBe(201);
    expect(mocks.state.events).toEqual(["risk", "auto:try_auto_publish"]);
    expect(mocks.state.publishRpc.map((call) => call.fn)).toEqual(["publish_video"]);
    expect((await res.json()).data.id).toBe("v-1");
  });

  it("still publishes and still asks for auto publish when scoring throws", async () => {
    mocks.state.riskThrows = true;

    const res = await post();

    expect(res.status).toBe(201);
    expect(mocks.state.events).toEqual(["risk", "auto:try_auto_publish"]);
  });

  it("keeps the 201 when auto publish declines", async () => {
    mocks.state.autoPublishReply = { published: false, reason: "NOT_TRANSCODED" };

    const res = await post();

    expect(res.status).toBe(201);
    expect((await res.json()).data.id).toBe("v-1");
  });

  it("keeps the 201 when the auto publish RPC throws", async () => {
    mocks.state.autoPublishThrows = true;

    const res = await post();

    expect(res.status).toBe(201);
  });
});

describe("POST /api/videos — cover fingerprint", () => {
  it("writes nothing when no cover is supplied", async () => {
    await post();
    expect(mocks.state.videoUpdates).toHaveLength(0);
  });

  it("stores the sha256 of the cover bytes and nothing else", async () => {
    await post(fakeCover(PNG));

    expect(mocks.state.videoUpdates).toHaveLength(1);
    expect(mocks.state.videoUpdates[0]).toEqual({
      coverFingerprint: createHash("sha256").update(Buffer.from(PNG)).digest("hex"),
    });
  });
});
