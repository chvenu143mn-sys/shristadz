import { describe, it, expect } from "vitest";
import { asRecord, clampText, isHttpUrl, isIdString, isUuid } from "./validate";

describe("clampText", () => {
  it("trims, strips control characters and clips to the bound", () => {
    expect(clampText("  hello\u0000world  ", 20)).toBe("hello world");
    expect(clampText("abcdefgh", 4)).toBe("abcd");
  });

  it("returns an empty string for a non-string", () => {
    expect(clampText(null, 10)).toBe("");
    expect(clampText(42, 10)).toBe("");
    expect(clampText({ text: "x" }, 10)).toBe("");
    expect(clampText(new File([], "x"), 10)).toBe("");
  });
});

describe("asRecord", () => {
  it("passes a plain object through", () => {
    expect(asRecord({ a: 1 })).toEqual({ a: 1 });
  });

  it("rejects every other JSON body shape", () => {
    expect(asRecord(null)).toBeNull();
    expect(asRecord([1, 2])).toBeNull();
    expect(asRecord("text")).toBeNull();
    expect(asRecord(7)).toBeNull();
    expect(asRecord(undefined)).toBeNull();
  });
});

describe("isIdString", () => {
  it("accepts the id shapes the text keys actually hold", () => {
    expect(isIdString("6f1c2b3a-8d4e-4f5a-9b6c-7d8e9f0a1b2c")).toBe(true);
    expect(isIdString("p_1.2:3")).toBe(true);
  });

  it("rejects separators, wildcards, spaces and overlong values", () => {
    expect(isIdString("a/b")).toBe(false);
    expect(isIdString("a*b")).toBe(false);
    expect(isIdString("a b")).toBe(false);
    expect(isIdString("a".repeat(129))).toBe(false);
    expect(isIdString("a".repeat(40), 32)).toBe(false);
  });

  it("rejects non-strings", () => {
    expect(isIdString(123)).toBe(false);
    expect(isIdString(null)).toBe(false);
  });
});

describe("isHttpUrl", () => {
  it("accepts http(s) and rejects anything else", () => {
    expect(isHttpUrl("https://example.com/path")).toBe(true);
    expect(isHttpUrl("http://localhost:3000")).toBe(true);
    expect(isHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isHttpUrl("https://")).toBe(false);
    expect(isHttpUrl("example.com")).toBe(false);
  });
});

describe("isUuid", () => {
  it("is exact, not merely uuid-ish", () => {
    expect(isUuid("6f1c2b3a-8d4e-4f5a-9b6c-7d8e9f0a1b2c")).toBe(true);
    expect(isUuid("6f1c2b3a8d4e4f5a9b6c7d8e9f0a1b2c")).toBe(false);
    expect(isUuid("6f1c2b3a-8d4e-4f5a-9b6c-7d8e9f0a1b2")).toBe(false);
  });
});
