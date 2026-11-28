import { describe, it, expect } from "vitest";
import {
  HASHTAG_REGEX,
  extractHashtags,
  highlightMatch,
  normalizeHashtag,
  parseHashtags,
  suggestHashtags,
  validateHashtag,
} from "./hashtags";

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

describe("normalizeHashtag", () => {
  it("drops the marker, trims and lowercases", () => {
    expect(normalizeHashtag("#Beauty")).toBe("beauty");
    expect(normalizeHashtag("  #SKINCARE  ")).toBe("skincare");
    expect(normalizeHashtag("Tech")).toBe("tech");
  });

  it("is idempotent", () => {
    expect(normalizeHashtag(normalizeHashtag("#HomeDecor"))).toBe("homedecor");
  });
});

describe("validateHashtag", () => {
  it("accepts a bare or marked tag", () => {
    expect(validateHashtag("beauty")).toBe(true);
    expect(validateHashtag("#beauty")).toBe(true);
    expect(validateHashtag("  #beauty  ")).toBe(true);
  });

  it("accepts letters, digits, underscores and accented characters", () => {
    expect(validateHashtag("grwm_2026")).toBe(true);
    expect(validateHashtag("café")).toBe(true);
    expect(validateHashtag("sảnphẩm")).toBe(true);
  });

  it("rejects empty input and a lone marker", () => {
    expect(validateHashtag("")).toBe(false);
    expect(validateHashtag("   ")).toBe(false);
    expect(validateHashtag("#")).toBe(false);
  });

  it("rejects punctuation and whitespace inside the tag", () => {
    expect(validateHashtag("#home-decor")).toBe(false);
    expect(validateHashtag("#two words")).toBe(false);
    expect(validateHashtag("#a#b")).toBe(false);
    expect(validateHashtag("#!")).toBe(false);
  });

  it("enforces the 100 character limit, measuring without the marker", () => {
    expect(validateHashtag("a".repeat(100))).toBe(true);
    expect(validateHashtag("#" + "a".repeat(100))).toBe(true);
    expect(validateHashtag("a".repeat(101))).toBe(false);
    expect(validateHashtag("#" + "a".repeat(101))).toBe(false);
  });
});

describe("HASHTAG_REGEX", () => {
  it("matches marked words and stops at punctuation", () => {
    expect("#beauty, #skincare!".match(HASHTAG_REGEX)).toEqual(["#beauty", "#skincare"]);
  });

  it("does not match a bare marker or a hash followed by a space", () => {
    expect("# notatag".match(HASHTAG_REGEX)).toBeNull();
  });
});

describe("extractHashtags", () => {
  it("returns tags without the marker, in order", () => {
    expect(extractHashtags("Loving #beauty and #skincare today")).toEqual([
      "beauty",
      "skincare",
    ]);
  });

  it("keeps the first occurrence's casing but dedupes case-insensitively", () => {
    expect(extractHashtags("#Beauty #beauty #BEAUTY #tech")).toEqual(["Beauty", "tech"]);
  });

  it("returns an empty array for text without tags", () => {
    expect(extractHashtags("no tags here")).toEqual([]);
    expect(extractHashtags("")).toEqual([]);
  });
});

describe("parseHashtags", () => {
  it("splits text and hashtag segments", () => {
    expect(parseHashtags("hi #tag end")).toEqual([
      { type: "text", value: "hi " },
      { type: "hashtag", value: "#tag", tag: "tag" },
      { type: "text", value: " end" },
    ]);
  });

  it("handles a leading hashtag and a trailing hashtag", () => {
    expect(parseHashtags("#one two #three")).toEqual([
      { type: "hashtag", value: "#one", tag: "one" },
      { type: "text", value: " two " },
      { type: "hashtag", value: "#three", tag: "three" },
    ]);
  });

  it("returns a single text part when there is nothing to split", () => {
    expect(parseHashtags("plain caption")).toEqual([{ type: "text", value: "plain caption" }]);
    expect(parseHashtags("")).toEqual([{ type: "text", value: "" }]);
  });

  it("does not depend on prior HASHTAG_REGEX state", () => {
    const caption = "#a #b";
    expect(parseHashtags(caption)).toEqual(parseHashtags(caption));
  });
});
