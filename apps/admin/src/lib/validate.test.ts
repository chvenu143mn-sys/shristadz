import { describe, it, expect } from "vitest";
import { VIDEO_STATUSES, VIDEO_TRANSITIONS, videoTransitionOk } from "./validate";

describe("VIDEO_TRANSITIONS", () => {
  it("covers every reachable status (DELETED is purge-only and intentionally absent)", () => {
    for (const s of VIDEO_STATUSES) {
      expect(VIDEO_TRANSITIONS[s]).toBeDefined();
    }
    expect(VIDEO_TRANSITIONS["DELETED"]).toBeUndefined();
  });

  it("rejects transitions from unknown or terminal states", () => {
    expect(videoTransitionOk("DELETED", "PUBLISHED")).toBe(false);
    expect(videoTransitionOk("NOPE", "PENDING")).toBe(false);
  });

  it("allows the moderation cycle PENDING -> PUBLISHED -> FLAGGED -> PUBLISHED", () => {
    expect(videoTransitionOk("PENDING", "PUBLISHED")).toBe(true);
    expect(videoTransitionOk("PUBLISHED", "FLAGGED")).toBe(true);
    expect(videoTransitionOk("FLAGGED", "PUBLISHED")).toBe(true);
  });

  it("keeps the moderation funnel one-way into review", () => {
    expect(videoTransitionOk("PENDING", "REJECTED")).toBe(true);
    expect(videoTransitionOk("REJECTED", "PENDING")).toBe(true);
    expect(videoTransitionOk("REJECTED", "PUBLISHED")).toBe(false);
  });

  it("does not allow re-publishing removed content directly — must re-enter review", () => {
    expect(videoTransitionOk("REMOVED", "PUBLISHED")).toBe(false);
    expect(videoTransitionOk("REMOVED", "PENDING")).toBe(true);
  });

  it("blocks arbitrary jumps like DRAFT -> PUBLISHED", () => {
    expect(videoTransitionOk("DRAFT", "PUBLISHED")).toBe(false);
    expect(videoTransitionOk("DRAFT", "PENDING")).toBe(true);
  });
});
