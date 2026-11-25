import { describe, expect, it } from "vitest";
import { sameOriginAllowed } from "./csrf";

describe("sameOriginAllowed", () => {
  const base = { origin: null, host: "admin.getnayi.com", secFetchSite: null, allowlist: [] };

  it("accepts a matching Origin", () => {
    expect(sameOriginAllowed({ ...base, origin: "https://admin.getnayi.com" })).toBe(true);
  });

  it("rejects a cross-site Origin", () => {
    expect(sameOriginAllowed({ ...base, origin: "https://evil.example" })).toBe(false);
  });

  it("honours an explicit CORS allowlist", () => {
    expect(
      sameOriginAllowed({ ...base, origin: "https://trusted.example", allowlist: ["https://trusted.example"] })
    ).toBe(true);
  });

  it("rejects an Origin-less mutation without same-origin fetch metadata", () => {
    expect(sameOriginAllowed({ ...base, method: "POST" })).toBe(false);
    expect(sameOriginAllowed({ ...base, method: "DELETE" })).toBe(false);
  });

  it("accepts an Origin-less mutation with same-origin fetch metadata", () => {
    expect(sameOriginAllowed({ ...base, method: "POST", secFetchSite: "same-origin" })).toBe(true);
  });

  it("does not challenge safe methods", () => {
    expect(sameOriginAllowed({ ...base, method: "GET" })).toBe(true);
  });
});
