import { describe, it, expect } from "vitest";
import { highlightMatch } from "./hashtags";

describe("highlightMatch", () => {
  it("returns plain text when query is empty", () => {
    expect(highlightMatch("hello world", "")).toEqual([{ text: "hello world", match: false }]);
  });

  it("returns plain text when query is only whitespace", () => {
    expect(highlightMatch("hello world", "  ")).toEqual([{ text: "hello world", match: false }]);
  });

  it("highlights a single match case-insensitively, preserving original casing", () => {
    expect(highlightMatch("Red Lipstick", "lip")).toEqual([
      { text: "Red ", match: false },
      { text: "Lip", match: true },
      { text: "stick", match: false },
    ]);
  });

  it("handles multiple occurrences", () => {
    expect(highlightMatch("lip lip lipstick", "lip")).toEqual([
      { text: "lip", match: true },
      { text: " ", match: false },
      { text: "lip", match: true },
      { text: " ", match: false },
      { text: "lip", match: true },
      { text: "stick", match: false },
    ]);
  });

  it("handles no match", () => {
    expect(highlightMatch("hello world", "xyz")).toEqual([{ text: "hello world", match: false }]);
  });

  it("handles empty text", () => {
    expect(highlightMatch("", "lip")).toEqual([{ text: "", match: false }]);
  });

  it("highlights when query equals full text", () => {
    expect(highlightMatch("lip", "lip")).toEqual([{ text: "lip", match: true }]);
  });

  it("handles overlapping-like adjacent matches (query appears at start)", () => {
    expect(highlightMatch("lipstick lip", "lip")).toEqual([
      { text: "lip", match: true },
      { text: "stick ", match: false },
      { text: "lip", match: true },
    ]);
  });
});
