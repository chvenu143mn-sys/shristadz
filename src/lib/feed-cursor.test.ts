import { describe, expect, it } from "vitest";
import { signFeedCursor, verifyFeedCursor } from "./feed-cursor";

const KEY = "test-secret";

describe("feed-cursor signing", () => {
  it("signs and verifies a cursor round-trip", () => {
    const raw = "2026-11-09T10:00:00Z|abc-123";
    const signed = signFeedCursor(raw, KEY);
    expect(signed).not.toBe(raw);
    expect(verifyFeedCursor(signed, KEY)).toBe(raw);
  });

  it("rejects a tampered payload", () => {
    const signed = signFeedCursor("2026-11-09T10:00:00Z|abc-123", KEY);
    const [payload, tag] = signed.split(".");
    const tampered = `${Buffer.from("2026-11-09T10:00:00Z|abc-999").toString("base64url")}.${tag}`;
    expect(verifyFeedCursor(tampered, KEY)).toBeNull();
  });

  it("rejects a wrong tag", () => {
    const signed = signFeedCursor("2026-11-09T10:00:00Z|abc-123", KEY);
    const [payload] = signed.split(".");
    expect(verifyFeedCursor(`${payload}.nottherighttag`, KEY)).toBeNull();
  });

  it("rejects malformed cursors", () => {
    expect(verifyFeedCursor("no-dot", KEY)).toBeNull();
    expect(verifyFeedCursor("", KEY)).toBeNull();
    expect(verifyFeedCursor("a.b", KEY)).toBeNull();
  });

  it("round-trips ranked cursors that carry a score segment", () => {
    const raw = "2026-11-09T10:00:00Z|abc-123|0.817234";
    expect(verifyFeedCursor(signFeedCursor(raw, KEY), KEY)).toBe(raw);
  });

  it("legacy mode: no secret passes raw cursors through", () => {
    const raw = "2026-11-09T10:00:00Z|abc-123";
    expect(signFeedCursor(raw, "")).toBe(raw);
    expect(verifyFeedCursor(raw, "")).toBe(raw);
    expect(verifyFeedCursor("not-a-cursor", "")).toBeNull();
  });
});
