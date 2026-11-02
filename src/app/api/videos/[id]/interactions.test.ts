import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";
import { POST as likePost } from "./like/route";
import { POST as savePost } from "./save/route";
import { POST as sharePost } from "./share/route";

const h = vi.hoisted(() => {
  const rpc = vi.fn();
  const maybeSingle = vi.fn();
  const limit = { ok: true as boolean, retryAfterMs: undefined as number | undefined };
  return {
    rpc,
    maybeSingle,
    limit,
    rateLimit: vi.fn(async (_opts: { key: string; limit: number; windowMs: number }) => limit),
  };
});

const VALID_ID = "3f1b2c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({
    rpc: h.rpc,
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: h.maybeSingle }) }) }),
  }),
}));

vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "ip",
  rateLimit: h.rateLimit,
  rateLimitedResponse: () => new Response("limited", { status: 429 }),
  LIKES: { limit: 60, windowMs: 60_000 },
  SAVES: { limit: 60, windowMs: 60_000 },
  SHARES: { limit: 30, windowMs: 60_000 },
}));

vi.mock("@/lib/session", () => ({
  requireAuth: async () => ({ id: "user-1" }),
}));

function call(post: typeof likePost, id: string) {
  return post(new Request("http://localhost/api") as NextRequest, {
    params: Promise.resolve({ id }),
  });
}

describe("video interaction routes", () => {
  beforeEach(() => {
    h.rpc.mockReset();
    h.maybeSingle.mockReset();
    h.rateLimit.mockClear();
    h.limit.ok = true;
    h.limit.retryAfterMs = undefined;
  });

  it("like returns liked plus the authoritative count", async () => {
    h.rpc.mockResolvedValue({ data: { liked: true }, error: null });
    h.maybeSingle.mockResolvedValue({ data: { likeCount: 7 } });

    const res = await call(likePost, VALID_ID);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ liked: true, likeCount: 7 });
    expect(h.rpc).toHaveBeenCalledWith("toggle_like", { p_video_id: VALID_ID });
  });

  it("save returns saved plus the authoritative count", async () => {
    h.rpc.mockResolvedValue({ data: { saved: false }, error: null });
    h.maybeSingle.mockResolvedValue({ data: { saveCount: 3 } });

    const res = await call(savePost, VALID_ID);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ saved: false, saveCount: 3 });
    expect(h.rpc).toHaveBeenCalledWith("toggle_save", { p_video_id: VALID_ID });
  });

  it("share returns both keys, defaulting shareCount to null", async () => {
    h.rpc.mockResolvedValue({ data: {}, error: null });

    const res = await call(sharePost, VALID_ID);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ counted: false, shareCount: null });
    expect(h.rpc).toHaveBeenCalledWith("increment_share_count", { p_video_id: VALID_ID });
    expect(h.maybeSingle).not.toHaveBeenCalled();
  });

  it("share passes the RPC counts through untouched", async () => {
    h.rpc.mockResolvedValue({ data: { counted: true, shareCount: 12 }, error: null });

    const res = await call(sharePost, VALID_ID);

    expect(await res.json()).toEqual({ counted: true, shareCount: 12 });
  });

  it("omits the counter key when the re-read yields no row", async () => {
    h.rpc.mockResolvedValue({ data: { liked: true }, error: null });
    h.maybeSingle.mockResolvedValue({ data: null });

    const res = await call(likePost, VALID_ID);

    expect(await res.json()).toEqual({ liked: true });
  });

  it("omits the counter key when the column is not a number", async () => {
    h.rpc.mockResolvedValue({ data: { saved: true }, error: null });
    h.maybeSingle.mockResolvedValue({ data: { saveCount: "3" } });

    const res = await call(savePost, VALID_ID);

    expect(await res.json()).toEqual({ saved: true });
  });

  it("still reports the toggle when the counter re-read fails", async () => {
    h.rpc.mockResolvedValue({ data: { saved: true }, error: null });
    h.maybeSingle.mockRejectedValue(new Error("read down"));

    const res = await call(savePost, VALID_ID);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ saved: true });
  });

  it.each([
    ["like", likePost],
    ["save", savePost],
    ["share", sharePost],
  ])("%s 404s a malformed id before calling the RPC", async (_name, post) => {
    const res = await call(post as typeof likePost, "../../etc/passwd");

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["like", likePost],
    ["save", savePost],
    ["share", sharePost],
  ])("%s maps an unauthorized RPC error to 401", async (_name, post) => {
    h.rpc.mockResolvedValue({ data: null, error: new Error("UNAUTHORIZED: nope") });

    const res = await call(post as typeof likePost, VALID_ID);

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  it.each([
    ["like", likePost, "Failed to toggle like"],
    ["save", savePost, "Failed to toggle save"],
    ["share", sharePost, "Failed to count share"],
  ])("%s 500s on an unexpected RPC error with its own copy", async (_name, post, message) => {
    h.rpc.mockResolvedValue({ data: null, error: new Error("boom") });

    const res = await call(post as typeof likePost, VALID_ID);

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: message });
  });

  it.each([
    ["like", likePost],
    ["save", savePost],
    ["share", sharePost],
  ])("%s rate-limits on its own namespace before touching the database", async (action, post) => {
    h.limit.ok = false;

    const res = await call(post as typeof likePost, VALID_ID);

    expect(res.status).toBe(429);
    expect(h.rpc).not.toHaveBeenCalled();
    expect(h.rateLimit.mock.calls.map((c) => (c[0] as { key: string }).key)).toEqual([
      `${action}:user:user-1`,
      `${action}:ip:ip`,
    ]);
  });

  it.each([
    ["like", likePost, "LIKES"],
    ["save", savePost, "SAVES"],
    ["share", sharePost, "SHARES"],
  ])("%s uses its own limit bucket shape", async (_name, post, expected) => {
    h.rpc.mockResolvedValue({ data: {}, error: null });
    h.maybeSingle.mockResolvedValue({ data: null });

    await call(post as typeof likePost, VALID_ID);

    const windows = expected === "SHARES" ? 30 : 60;
    for (const [opts] of h.rateLimit.mock.calls) {
      expect((opts as { limit: number }).limit).toBe(windows);
    }
  });
});