import { describe, it, expect } from "vitest";
import { highlightMatch, suggestHashtags } from "./hashtags";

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

describe("suggestHashtags", () => {
  const trending = ["makeup", "skincare", "lipstick", "foundation", "eyeliner"];

  it("returns empty array when query is empty", () => {
    expect(suggestHashtags("", trending)).toEqual([]);
  });

  it("returns empty array when query is only whitespace", () => {
    expect(suggestHashtags("   ", trending)).toEqual([]);
  });

  it("returns empty array when localTrending is empty", () => {
    expect(suggestHashtags("lip", [])).toEqual([]);
  });

  it("matches tags that start with the query (case-insensitive)", () => {
    expect(suggestHashtags("lip", trending)).toEqual(["lipstick"]);
  });

  it("matches tags that contain the query (case-insensitive)", () => {
    expect(suggestHashtags("car", trending)).toEqual(["skincare"]);
  });

  it("sorts by localTrending priority first, then alphabetical", () => {
    const tags = ["zebra", "apple", "mango", "banana"];
    // All contain 'a'  -  priority is by index in the array (zebra=0, apple=1, mango=2, banana=3)
    expect(suggestHashtags("a", tags)).toEqual(["zebra", "apple", "mango", "banana"].slice(0, 8));
  });

  it("respects the limit parameter", () => {
    const tags = ["lip1", "lip2", "lip3", "lip4", "lip5"];
    expect(suggestHashtags("lip", tags, 3)).toEqual(["lip1", "lip2", "lip3"]);
  });

  it("preserves localTrending priority order", () => {
    const tags = ["makeup", "lipstick", "foundation", "lipgloss"];
    // "lip" matches both "lipstick" (index 1) and "lipgloss" (index 3)
    // lipstick has higher priority (lower index)
    expect(suggestHashtags("lip", tags)).toEqual(["lipstick", "lipgloss"]);
  });
});
