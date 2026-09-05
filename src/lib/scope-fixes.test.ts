import { describe, it, expect } from "vitest";
import { isShadowBanned, isSpamText, setShadowBanned } from "./moderation";
import { cacheKey } from "./redis";
import { requestId } from "./http";
import { normalizeSearchType } from "@/lib/validate";

describe("M-spam stateless", () => {
  it("detects url on repeated calls", () => {
    const t = "check https://example.com/x";
    expect(isSpamText(t).hasUrl).toBe(true);
    expect(isSpamText(t).hasUrl).toBe(true);
    expect(isSpamText(t).hasUrl).toBe(true);
  });
});

describe("M-cachekey hash", () => {
  it("does not collide on long distinct inputs", () => {
    const a = cacheKey("t", { v: "a".repeat(500) });
    const b = cacheKey("t", { v: "b".repeat(500) });
    expect(a).not.toBe(b);
  });
  it("keeps prefix readable", () => {
    expect(cacheKey("search:v1", { q: "x" }).startsWith("search:v1:")).toBe(true);
  });
  it("does not collide when inputs diverge past char 120", () => {
    const a = cacheKey("t", { v: `${"x".repeat(200)}A` });
    const b = cacheKey("t", { v: `${"x".repeat(200)}B` });
    expect(a).not.toBe(b);
  });
  it("is deterministic", () => {
    expect(cacheKey("t", { b: 1, a: 2 })).toBe(cacheKey("t", { a: 2, b: 1 }));
  });
});

describe("M-requestId proxy-stamped", () => {
  it("prefers x-gn-rid over client x-request-id", () => {
    const req = new Request("http://localhost/", {
      headers: { "x-gn-rid": "proxy-id", "x-request-id": "spoof-id" },
    });
    expect(requestId(req)).toBe("proxy-id");
  });
  it("ignores a client-supplied x-request-id", () => {
    const req = new Request("http://localhost/", {
      headers: { "x-request-id": "spoof-id" },
    });
    expect(requestId(req)).not.toBe("spoof-id");
  });
  it("falls back to a fresh id when absent", () => {
    const req = new Request("http://localhost/");
    expect(typeof requestId(req)).toBe("string");
  });
});

describe("M-search type allowlist", () => {
  it("passes known values through", () => {
    for (const t of ["all", "videos", "creators", "brands", "products", "categories"]) {
      expect(normalizeSearchType(t)).toBe(t);
    }
  });
  it("defaults invalid values to all", () => {
    expect(normalizeSearchType("videos;DROP")).toBe("all");
    expect(normalizeSearchType(null)).toBe("all");
    expect(normalizeSearchType("")).toBe("all");
  });
});

describe("H-A1 shadowban read is pure", () => {
  it("repeated reads do not consume quota", async () => {
    const uid = `sb-test-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await setShadowBanned(uid);
    for (let i = 0; i < 5; i++) {
      expect(await isShadowBanned(uid)).toBe(false);
    }
  });
});
