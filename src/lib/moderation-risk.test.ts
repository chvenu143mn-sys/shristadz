import { describe, expect, it } from "vitest";
import { assessVideoRisk } from "./moderation-risk";

const NOW = new Date("2026-11-26T12:00:00.000Z");

function assess(overrides: Partial<Parameters<typeof assessVideoRisk>[0]> = {}) {
  return assessVideoRisk({
    title: "Morning skincare routine for dry skin",
    description: "Three steps I use every day.",
    now: NOW,
    ...overrides,
  });
}

describe("assessVideoRisk", () => {
  it("leaves a clean caption at zero risk and auto-passes", () => {
    const result = assess();
    expect(result.score).toBe(0);
    expect(result.labels).toEqual([]);
    expect(result.decision).toBe("AUTO_PASS");
  });

  it("detects phone numbers, emails and links as contact_info", () => {
    const phone = assess({ title: "Call 9876543210 for orders" });
    expect(phone.labels).toContain("contact_info");
    expect(phone.score).toBe(35);

    const email = assess({ title: "Mail me at shop@example.com" });
    expect(email.labels).toContain("contact_info");

    const link = assess({ title: "Full review at www.example.com" });
    expect(link.labels).toContain("contact_info");
  });

  it("scales the spam_phrase weight with the number of matched phrases", () => {
    const one = assess({ title: "Buy now" });
    expect(one.score).toBe(20);

    const two = assess({ title: "Buy now — click here" });
    expect(two.score).toBe(30);

    const many = assess({ title: "Buy now click here dm me whatsapp telegram" });
    expect(many.score).toBe(50);
  });

  it("flags an all-caps title as shouting", () => {
    const result = assess({ title: "THIS IS A VERY LOUD TITLE" });
    expect(result.labels).toContain("shouting");
    expect(result.score).toBe(10);
  });

  it("does not flag shouting for short or mixed-case titles", () => {
    expect(assess({ title: "NEW" }).labels).not.toContain("shouting");
    expect(assess({ title: "New Video From Me" }).labels).not.toContain("shouting");
  });

  it("flags more than ten hashtags as keyword stuffing", () => {
    const tags = Array.from({ length: 11 }, (_, i) => `#tag${i}`);
    const result = assess({ hashtags: tags });
    expect(result.labels).toContain("hashtag_stuffing");
    expect(result.score).toBe(10);
  });

  it("flags a creator account younger than 24 hours", () => {
    const fresh = assess({ creatorCreatedAt: "2026-11-26T06:00:00.000Z" });
    expect(fresh.labels).toContain("new_account");

    const old = assess({ creatorCreatedAt: "2026-10-01T00:00:00.000Z" });
    expect(old.labels).not.toContain("new_account");
  });

  it("caps prior removals and rejections", () => {
    const result = assess({ priorRemovals: 5, priorRejections: 9 });
    expect(result.labels).toContain("prior_removals");
    expect(result.labels).toContain("prior_rejections");
    // 30 (removals cap) + 15 (rejections cap)
    expect(result.score).toBe(45);
  });

  it("marks an exact duplicate as AUTO_DUPLICATE regardless of other signals", () => {
    const result = assess({ duplicateOf: "0b6c1f4e-0000-4000-8000-000000000000" });
    expect(result.decision).toBe("AUTO_DUPLICATE");
    expect(result.labels).toContain("duplicate_content");
    expect(result.score).toBe(70);
  });

  it("holds (does not pass) once two strong signals cross the band", () => {
    const result = assess({
      title: "Call 9876543210 — buy now",
    });
    expect(result.score).toBeGreaterThanOrEqual(50);
    expect(result.decision).toBe("AUTO_HELD");
  });

  it("never exceeds 100", () => {
    const result = assess({
      title: "BUY NOW CALL 9876543210 SHOP@EXAMPLE.COM WWW.EXAMPLE.COM",
      hashtags: Array.from({ length: 20 }, (_, i) => `#t${i}`),
      creatorCreatedAt: "2026-11-26T11:59:00.000Z",
      priorRemovals: 10,
      priorRejections: 10,
      duplicateOf: "0b6c1f4e-0000-4000-8000-000000000000",
    });
    expect(result.score).toBe(100);
  });

  it("strips zero-width characters before matching", () => {
    const result = assess({ title: "buy\u200bnow" });
    expect(result.labels).toContain("spam_phrase");
  });

  it("does not flag ordinary captions containing a period", () => {
    const result = assess({ title: "My morning routine. Simple and quick." });
    expect(result.labels).toEqual([]);
  });
});
