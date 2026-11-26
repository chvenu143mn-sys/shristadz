import { describe, expect, it } from "vitest";
import { PAGE_SIZE, pageIndexFor, pushCursor, shouldReturnToHead } from "./review-page";

describe("pageIndexFor", () => {
  it("maps page 1 to the head", () => {
    expect(pageIndexFor(1, [null])).toBe(0);
  });

  it("maps page N to the cursor stored when Next left page N-1", () => {
    expect(pageIndexFor(2, [null, "cursor-1"])).toBe(1);
    expect(pageIndexFor(3, [null, "cursor-1", "cursor-2"])).toBe(2);
  });

  it("clamps a page number past the stack instead of returning a hole", () => {
    expect(pageIndexFor(9, [null, "cursor-1"])).toBe(1);
  });

  it("never returns a negative index for an empty stack", () => {
    expect(pageIndexFor(1, [])).toBe(0);
  });
});

describe("pushCursor", () => {
  it("appends the cursor for the next page", () => {
    expect(pushCursor([null], 1, "cursor-1")).toEqual([null, "cursor-1"]);
    expect(pushCursor([null, "cursor-1"], 2, "cursor-2")).toEqual([null, "cursor-1", "cursor-2"]);
  });

  it("drops the forward branch when Next is pressed again from an earlier page", () => {
    expect(pushCursor([null, "cursor-1", "cursor-2"], 1, "fresh")).toEqual([null, "fresh"]);
  });

  it("does not mutate the stored stack", () => {
    const cursors: Array<string | null> = [null];
    pushCursor(cursors, 1, "cursor-1");
    expect(cursors).toEqual([null]);
  });
});

describe("shouldReturnToHead", () => {
  it("keeps the head even when it is empty", () => {
    expect(shouldReturnToHead(0, 0)).toBe(false);
  });

  it("returns to the head when the page the operator is on is empty", () => {
    expect(shouldReturnToHead(2, 0)).toBe(true);
  });

  it("stays put while the current page still has rows", () => {
    expect(shouldReturnToHead(2, 30)).toBe(false);
  });
});

describe("PAGE_SIZE", () => {
  it("matches the page size the queue asks the API for", () => {
    expect(PAGE_SIZE).toBe(50);
  });
});
