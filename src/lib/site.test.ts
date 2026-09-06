import { describe, it, expect, afterEach } from "vitest";
import { CANONICAL_SITE_URL, siteUrl } from "./site";

const KEY = "NEXT_PUBLIC_SITE_URL";
const prev = process.env[KEY];

afterEach(() => {
  if (prev === undefined) delete process.env[KEY];
  else process.env[KEY] = prev;
});

describe("siteUrl", () => {
  it("strips trailing slashes (no // join bugs)", () => {
    process.env[KEY] = "https://www.getnayi.com/";
    expect(siteUrl()).toBe("https://www.getnayi.com");
  });
  it("strips stray paths down to the origin", () => {
    process.env[KEY] = "https://www.getnayi.com/app/";
    expect(siteUrl()).toBe("https://www.getnayi.com");
  });
  it("falls back to canonical on missing/invalid values", () => {
    delete process.env[KEY];
    expect(siteUrl()).toBe(CANONICAL_SITE_URL);
    process.env[KEY] = "not a url";
    expect(siteUrl()).toBe(CANONICAL_SITE_URL);
    process.env[KEY] = "http://evil.com";
    expect(siteUrl()).toBe(CANONICAL_SITE_URL);
  });
  it("preserves localhost for local dev", () => {
    process.env[KEY] = "http://localhost:3000";
    expect(siteUrl()).toBe("http://localhost:3000");
  });
});
