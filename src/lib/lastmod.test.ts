import { describe, it, expect } from "vitest";
import { toW3cLastmod } from "./lastmod";

// Google accepts whole seconds with an explicit offset (Google lastmod post:
// 2005-02-21T18:00:15+00:00) or a bare date (2005-02-21).
const ACCEPTED = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}\+00:00)?$/;

describe("toW3cLastmod", () => {
  it("normalizes the exact values get_sitemap_data returns", () => {
    expect(toW3cLastmod("2026-08-10T17:50:42.028")).toBe("2026-08-10T17:50:42+00:00");
    expect(toW3cLastmod("2026-07-27T07:07:21.545")).toBe("2026-07-27T07:07:21+00:00");
    expect(toW3cLastmod("2026-07-27T07:07:21.85")).toBe("2026-07-27T07:07:21+00:00");
    expect(toW3cLastmod("2026-07-27T07:07:21.972")).toBe("2026-07-27T07:07:21+00:00");
  });

  it("never emits fractional seconds (Google: 'Invalid date')", () => {
    const inputs = [
      "2026-08-10T17:50:42.028",
      "2026-08-10T17:50:42.028Z",
      "2026-08-10T17:50:42.999+05:30",
      "2026-08-10 17:50:42.028",
    ];
    for (const input of inputs) {
      const out = toW3cLastmod(input);
      expect(out, input).toBeDefined();
      expect(out).not.toMatch(/\.\d/);
      expect(out, input).toMatch(ACCEPTED);
    }
  });

  it("treats a zone-less value as UTC (db TimeZone is UTC)", () => {
    expect(toW3cLastmod("2026-08-10T17:50:42")).toBe("2026-08-10T17:50:42+00:00");
    expect(toW3cLastmod("2026-08-10 17:50:42")).toBe("2026-08-10T17:50:42+00:00");
  });

  it("converts an explicit non-UTC offset to UTC", () => {
    expect(toW3cLastmod("2026-08-10T17:50:42+05:30")).toBe("2026-08-10T12:20:42+00:00");
    expect(toW3cLastmod("2026-08-10T17:50:42Z")).toBe("2026-08-10T17:50:42+00:00");
  });

  it("passes a bare date through unchanged (valid W3C form)", () => {
    expect(toW3cLastmod("2026-08-10")).toBe("2026-08-10");
  });

  it("returns undefined rather than emitting a value Google would flag", () => {
    expect(toW3cLastmod(undefined)).toBeUndefined();
    expect(toW3cLastmod(null)).toBeUndefined();
    expect(toW3cLastmod("")).toBeUndefined();
    expect(toW3cLastmod("   ")).toBeUndefined();
    expect(toW3cLastmod("not-a-date")).toBeUndefined();
    expect(toW3cLastmod("2026-13-45T99:99:99")).toBeUndefined();
  });
});
