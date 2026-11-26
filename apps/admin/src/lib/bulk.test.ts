import { describe, it, expect } from "vitest";
import { cleanBulkIds, parseBulkRequest, MAX_BULK_IDS } from "./bulk";
import { DEAL_STATUSES, VIDEO_STATUSES } from "./validate";

const COMMENT_ACTIONS = new Set(["DELETE", "RESTORE"]);

describe("cleanBulkIds", () => {
  it("drops non-strings, trims, and empties", () => {
    expect(cleanBulkIds(["  a  ", 1, null, "", "   ", "b"])).toEqual(["a", "b"]);
  });

  it("returns [] for a non-array", () => {
    expect(cleanBulkIds("a,b")).toEqual([]);
    expect(cleanBulkIds(undefined)).toEqual([]);
  });

  it("strips PostgREST filter metacharacters", () => {
    expect(cleanBulkIds(['a,b', 'c(d)', 'e"f', "g\\h"])).toEqual(["ab", "cd", "ef", "gh"]);
  });

  it("preserves order and duplicates", () => {
    expect(cleanBulkIds(["b", "a", "b"])).toEqual(["b", "a", "b"]);
  });
});

describe("parseBulkRequest", () => {
  it("accepts a valid body and upper-cases the value", async () => {
    const parsed = parseBulkRequest(
      { ids: ["a", "b"], status: "published" },
      "status",
      VIDEO_STATUSES,
      "Valid status is required"
    );
    expect(parsed).toEqual({ ok: true, ids: ["a", "b"], value: "PUBLISHED" });
  });

  it.each([VIDEO_STATUSES, DEAL_STATUSES, COMMENT_ACTIONS])(
    "is case-insensitive over every enum set",
    async (set) => {
      const [sample] = [...set];
      const parsed = parseBulkRequest({ ids: ["a"], status: sample.toLowerCase() }, "status", set, "nope");
      expect(parsed.ok).toBe(true);
    }
  );

  it("rejects a missing ids array before reading the enum", async () => {
    const res = parseBulkRequest({ status: "PUBLISHED" }, "status", VIDEO_STATUSES, "Valid status is required");
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error("expected failure");
    expect(res.error.status).toBe(400);
    expect(await res.error.json()).toEqual({ error: "ids array is required" });
  });

  it("rejects an empty ids array", async () => {
    const res = parseBulkRequest({ ids: [], status: "PUBLISHED" }, "status", VIDEO_STATUSES, "Valid status is required");
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error("expected failure");
    expect(await res.error.json()).toEqual({ error: "ids array is required" });
  });

  it("rejects a value outside the enum with the caller's copy", async () => {
    const res = parseBulkRequest({ ids: ["a"], status: "NOPE" }, "status", VIDEO_STATUSES, "Valid status is required");
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error("expected failure");
    expect(res.error.status).toBe(400);
    expect(await res.error.json()).toEqual({ error: "Valid status is required" });
  });

  it.each([[null], [undefined], [7], [{}]])("rejects a non-string value (%s)", async (value) => {
    const res = parseBulkRequest({ ids: ["a"], status: value }, "status", VIDEO_STATUSES, "Valid status is required");
    expect(res.ok).toBe(false);
  });

  it("rejects an ids array that cleans down to nothing", async () => {
    const res = parseBulkRequest(
      { ids: ["  ", 1, null], status: "PUBLISHED" },
      "status",
      VIDEO_STATUSES,
      "Valid status is required"
    );
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error("expected failure");
    expect(await res.error.json()).toEqual({ error: "No valid ids provided" });
  });

  it("reads the value from a caller-named field", async () => {
    const parsed = parseBulkRequest(
      { ids: ["a"], action: "delete" },
      "action",
      COMMENT_ACTIONS,
      "Valid action is required (delete or restore)"
    );
    expect(parsed).toEqual({ ok: true, ids: ["a"], value: "DELETE" });
  });

  it("accepts a selection right up to the cap", async () => {
    const ids = Array.from({ length: MAX_BULK_IDS }, (_, i) => `id-${i}`);
    const parsed = parseBulkRequest({ ids, status: "PUBLISHED" }, "status", VIDEO_STATUSES, "nope");
    expect(parsed.ok).toBe(true);
  });

  it("rejects one id past the cap instead of letting the URL blow out", async () => {
    const ids = Array.from({ length: MAX_BULK_IDS + 1 }, (_, i) => `id-${i}`);
    const res = parseBulkRequest({ ids, status: "PUBLISHED" }, "status", VIDEO_STATUSES, "nope");
    expect(res.ok).toBe(false);
    if (res.ok) throw new Error("expected failure");
    expect(res.error.status).toBe(400);
    expect(await res.error.json()).toEqual({
      error: `Select at most ${MAX_BULK_IDS} items at a time`,
    });
  });
});