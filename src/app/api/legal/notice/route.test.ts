import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const h = vi.hoisted(() => ({
  acknowledgeNotice: vi.fn(async () => ({ ok: true, decision: "ACKNOWLEDGED" })),
  rateOk: true,
}));

vi.mock("@/lib/session", () => ({ requireAuth: vi.fn(async () => ({ id: "u1" })) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({})) }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: vi.fn(async () => ({ ok: h.rateOk, retryAfterMs: 60_000 })),
  rateLimitForCaller: vi.fn(async () => ({ ok: h.rateOk, retryAfterMs: 60_000 })),
  rateLimitedResponse: (ms: number) => new Response("rate", { status: 429 }),
  ipKey: () => "ip",
}));
vi.mock("@/lib/legal", () => ({ acknowledgeNotice: h.acknowledgeNotice }));
vi.mock("@/lib/legal-status-cache", () => ({ invalidateStatusCache: vi.fn() }));

import { POST } from "./route";

const req = (body: unknown) =>
  new NextRequest("http://localhost/api/legal/notice", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });

describe("POST /api/legal/notice", () => {
  beforeEach(() => {
    h.acknowledgeNotice.mockClear();
    h.rateOk = true;
  });

  it("401s without a session", async () => {
    const { requireAuth } = await import("@/lib/session");
    vi.mocked(requireAuth).mockRejectedValueOnce(new Error("Unauthorized"));
    expect((await POST(req({ documentId: "d1", versionId: "v1", source: "POPUP" }))).status).toBe(401);
  });

  it("400s on missing document/version ids", async () => {
    const res = await POST(req({}));
    expect(res.status).toBe(400);
    expect(h.acknowledgeNotice).not.toHaveBeenCalled();
  });

  it("400s on invalid source/acceptanceMethod/requestId", async () => {
    expect((await POST(req({ documentId: "d1", versionId: "v1", source: "NOPE" }))).status).toBe(400);
    expect((await POST(req({ documentId: "d1", versionId: "v1", acceptanceMethod: "NOPE" }))).status).toBe(400);
    expect((await POST(req({ documentId: "d1", versionId: "v1", requestId: "x".repeat(65) }))).status).toBe(400);
    expect(h.acknowledgeNotice).not.toHaveBeenCalled();
  });

  it("forwards requestId to the RPC wrapper", async () => {
    const res = await POST(req({ documentId: "d1", versionId: "v1", source: "POPUP", requestId: "req-1" }));
    expect(res.status).toBe(200);
    expect(h.acknowledgeNotice).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ requestId: "req-1" }));
  });

  it("maps guard errors to stable codes", async () => {
    h.acknowledgeNotice.mockRejectedValueOnce(new Error("document is not a notice"));
    const res = await POST(req({ documentId: "d1", versionId: "v1", source: "POPUP" }));
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("DOCUMENT_NOT_A_NOTICE");
  });
});
