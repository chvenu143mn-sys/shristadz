import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

const h = vi.hoisted(() => {
  const state = {
    queries: [] as Array<{ table: string; updated?: unknown }>,
    results: {} as Record<string, Array<{ data?: any; error?: any }>>,
  };
  const dequeue = (table: string) => {
    const queue = state.results[table];
    return queue && queue.length ? queue.shift()! : { data: [], error: null };
  };
  function builder(table: string) {
    const record = { table, updated: undefined as unknown };
    state.queries.push(record);
    const q: any = {};
    for (const m of ["select", "update", "eq", "in", "order", "range"]) {
      q[m] = (...args: any[]) => {
        if (m === "update") record.updated = args[0];
        return q;
      };
    }
    q.maybeSingle = async () => dequeue(table);
    q.single = async () => dequeue(table);
    q.then = (onF: any, onR: any) => Promise.resolve(dequeue(table)).then(onF, onR);
    return q;
  }
  return { state, admin: { from: (table: string) => builder(table) } };
});

const readiness = vi.hoisted(() => ({ ready: true, reason: undefined as string | undefined }));

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({ user: { id: "admin-1" } })),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));
vi.mock("@/lib/audit", () => ({ logAdminAction: vi.fn(async () => undefined) }));
vi.mock("@/lib/notify", () => ({ notifyUser: vi.fn(async () => undefined), videoStatusAlert: vi.fn(() => null) }));
vi.mock("@/lib/bunny-readiness", () => ({
  bunnyPlaybackReady: vi.fn(async () => ({ ...readiness })),
}));

import { PATCH } from "./route";

function patchReq(body: unknown): NextRequest {
  return new Request("http://localhost/api/admin/videos", {
    method: "PATCH",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  }) as NextRequest;
}

function seedVideo() {
  h.state.results["Video"] = [
    {
      data: {
        id: "v1",
        status: "PENDING",
        title: "Test",
        creatorId: null,
        videoUrl: "https://vz-example.b-cdn.net/6345a3c3-a42b-4cb3-a200-a999ca87b864/playlist.m3u8",
      },
    },
    { data: [{ id: "v1" }], error: null },
  ];
}

describe("PATCH /api/videos — Bunny encoding gate", () => {
  beforeEach(() => {
    h.state.queries.length = 0;
    h.state.results = {};
    readiness.ready = true;
    readiness.reason = undefined;
  });

  it("refuses to publish a video whose Bunny asset is not encoded", async () => {
    readiness.ready = false;
    readiness.reason = "Bunny encoding not finished (status 0)";
    seedVideo();
    const res = await PATCH(patchReq({ id: "v1", status: "PUBLISHED" }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/encoding/i);
    expect(h.state.queries.some((q) => q.updated !== undefined)).toBe(false);
  });

  it("allows publishing once Bunny reports a playable asset", async () => {
    seedVideo();
    const res = await PATCH(patchReq({ id: "v1", status: "PUBLISHED" }));
    expect(res.status).toBe(200);
    const update = h.state.queries.find((q) => q.updated !== undefined);
    expect((update!.updated as any).status).toBe("PUBLISHED");
  });

  it("does not gate non-publish transitions", async () => {
    readiness.ready = false;
    seedVideo();
    const res = await PATCH(patchReq({ id: "v1", status: "REJECTED" }));
    expect(res.status).toBe(200);
  });
});
