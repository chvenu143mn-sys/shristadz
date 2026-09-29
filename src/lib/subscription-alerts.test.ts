import { describe, it, expect, afterEach, vi } from "vitest";
import {
  daysUntilRenewal,
  istDayNumber,
  istDayStartMs,
  shouldEmailExpiry,
  buildAlert,
  EXPIRY_EMAIL_DAYS,
} from "./subscription-alerts";
import { sendEmail } from "./email";

describe("IST day math", () => {
  it("istDayNumber is stable across UTC days but flips at IST midnight", () => {
    expect(istDayNumber(Date.parse("2026-09-28T17:00:00Z"))).toBe(
      istDayNumber(Date.parse("2026-09-28T18:29:59Z"))
    );
    expect(istDayNumber(Date.parse("2026-09-28T18:30:00Z"))).toBe(
      istDayNumber(Date.parse("2026-09-29T17:59:59Z"))
    );
  });

  it("counts calendar days in IST, not 24h blocks", () => {
    // 09:30 IST 28 Sep → 15:30 IST 1 Oct = 3 IST calendar days
    const now = Date.parse("2026-09-28T04:00:00Z");
    const renews = Date.parse("2026-10-01T10:00:00Z");
    expect(daysUntilRenewal(renews, now)).toBe(3);
  });

  it("flips to 1 as soon as IST date rolls, even though <24h passed", () => {
    const now = Date.parse("2026-09-28T17:00:00Z"); // 22:30 IST 28 Sep
    const renews = Date.parse("2026-09-29T04:00:00Z"); // 09:30 IST 29 Sep
    expect(daysUntilRenewal(renews, now)).toBe(1);
  });

  it("is 0 on the same IST day and negative after the date passes", () => {
    const now = Date.parse("2026-09-28T04:00:00Z");
    expect(daysUntilRenewal(Date.parse("2026-09-28T18:00:00Z"), now)).toBe(0);
    expect(daysUntilRenewal(Date.parse("2026-09-27T10:00:00Z"), now)).toBe(-1);
  });

  it("istDayStartMs points at IST midnight expressed as a UTC instant", () => {
    // 2026-09-28 00:00 IST == 2026-09-27 18:30 UTC
    expect(new Date(istDayStartMs(Date.parse("2026-09-28T04:00:00Z"))).toISOString()).toBe(
      "2026-09-27T18:30:00.000Z"
    );
  });
});

describe("expiry email ladder", () => {
  it("emails only on day 7, 3 and 1", () => {
    expect([...EXPIRY_EMAIL_DAYS]).toEqual([7, 3, 1]);
    for (const d of [7, 3, 1]) expect(shouldEmailExpiry(d)).toBe(true);
    for (const d of [6, 5, 4, 2, 0, -1, 8]) expect(shouldEmailExpiry(d)).toBe(false);
  });
});

describe("alert copy", () => {
  const base = { planName: "Creator Silver", renewsAt: "2026-10-05T10:00:00Z" };

  it("payment success names the plan", () => {
    const a = buildAlert("payment_success", { ...base, endsWord: false });
    expect(a.title).toBe("Payment successful");
    expect(a.body).toContain("Creator Silver");
    expect(a.emailSubject.length).toBeGreaterThan(0);
  });

  it("cancelled promises retained access until the date", () => {
    const a = buildAlert("cancelled", { ...base, endsWord: true });
    expect(a.title).toBe("Subscription cancelled");
    expect(a.body).toContain("won't renew");
    expect(a.body).toContain("5 Oct");
  });

  it("expiring ACTIVE says renews, with a special day-1 title", () => {
    const d7 = buildAlert("expiring", { ...base, endsWord: false, daysLeft: 7 });
    expect(d7.title).toBe("Your plan renews in 7 days");
    const d1 = buildAlert("expiring", { ...base, endsWord: false, daysLeft: 1 });
    expect(d1.title).toBe("Your plan renews tomorrow");
    expect(d7.body).toContain("No action needed");
  });

  it("expiring CANCELLED says access ends instead of renews", () => {
    const a = buildAlert("expiring", { ...base, endsWord: true, daysLeft: 3 });
    expect(a.title).toBe("Your access ends in 3 days");
    expect(a.body).toContain("Access ends");
    expect(a.body).not.toContain("renews automatically");
  });

  it("titles stay within the 120-char notification limit", () => {
    for (const kind of ["payment_success", "cancelled", "expiring"] as const) {
      const a = buildAlert(kind, { ...base, endsWord: false, daysLeft: 7 });
      expect(a.title.length).toBeLessThanOrEqual(120);
      expect(a.body.length).toBeLessThanOrEqual(500);
    }
  });
});

describe("sendEmail degradation", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("skips cleanly when no API key is configured", async () => {
    vi.stubEnv("ZEPTOMAIL_API_KEY", "");
    const res = await sendEmail({ to: "x@y.z", subject: "s", html: "<p>hi</p>" });
    expect(res).toEqual({ ok: false, skipped: true, error: "no_api_key" });
  });
});
