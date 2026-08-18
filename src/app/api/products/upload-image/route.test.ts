import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";

vi.mock("@/lib/session", () => ({ requireAuth: async () => ({ id: "u1" }) }));
vi.mock("@/lib/bunny", () => ({
  uploadStorageFile: async (_p: string, _f: unknown, _m: string) => "https://cdn.example/products/u1/1.jpg",
}));
vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "ip",
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: () => new Response("limited", { status: 429 }),
}));

function fileOf(name: string, type: string, bytes: Uint8Array<ArrayBuffer>): File {
  return new File([bytes], name, { type });
}

const JPEG = new Uint8Array(
  Buffer.from(
    "/9j/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAEAAQDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AKpgA//Z",
    "base64"
  )
);

describe("POST /api/products/upload-image", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("returns url for a valid jpeg", async () => {
    const form = new FormData();
    form.set("file", fileOf("p.jpg", "image/jpeg", JPEG));
    const res = await POST(new Request("http://localhost/api/products/upload-image", { method: "POST", body: form }));
    expect(res.status).toBe(200);
    expect((await res.json()).url).toMatch(/^https:\/\/cdn\.example/);
  });

  it("rejects when no file", async () => {
    const form = new FormData();
    const res = await POST(new Request("http://localhost/api/products/upload-image", { method: "POST", body: form }));
    expect(res.status).toBe(400);
  });

  it("rejects non-image content", async () => {
    const form = new FormData();
    form.set("file", fileOf("p.txt", "text/plain", new Uint8Array(new TextEncoder().encode("hello"))));
    const res = await POST(new Request("http://localhost/api/products/upload-image", { method: "POST", body: form }));
    expect(res.status).toBe(400);
  });
});