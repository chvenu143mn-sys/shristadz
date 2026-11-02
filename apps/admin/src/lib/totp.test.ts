import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateSecret, isTotpSecretValid, otpauthUri, totpAt, totpMatches, verifyTotp } from "./totp";

/**
 * RFC 4226 Appendix D test key ("12345678901234567890") in RFC 4648 base32.
 * Every HOTP value in that appendix is a six-digit number, so the 6-digit
 * `code % 10^6` truncation this module applies reproduces the published vectors
 * exactly. These are external expectations, not values computed by the module
 * under test.
 */
const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
const RFC_HOTP = [
  "755224",
  "287082",
  "359152",
  "969429",
  "338314",
  "254676",
  "287922",
  "162583",
  "399871",
  "520489",
];

const STEP = 30;

describe("totpAt (RFC 4226 vectors)", () => {
  it.each(RFC_HOTP.map((code, counter) => [counter, code]))(
    "counter %i matches the published HOTP value",
    (counter, code) => {
      expect(totpAt(RFC_SECRET, counter * STEP)).toBe(code);
    }
  );

  it("treats the secret case-insensitively and ignores base32 padding", () => {
    expect(totpAt(RFC_SECRET.toLowerCase(), 0)).toBe(RFC_HOTP[0]);
    expect(totpAt(`${RFC_SECRET}======`, 0)).toBe(RFC_HOTP[0]);
  });

  it("rejects a secret containing a non-base32 character", () => {
    expect(() => totpAt("GEZDGNBVGY3TQOJQ11111111", 0)).toThrow(/Invalid base32/);
  });
});

describe("totpMatches", () => {
  it("accepts the code for the exact instant and nothing else", () => {
    expect(totpMatches(RFC_SECRET, 0, RFC_HOTP[0])).toBe(true);
    expect(totpMatches(RFC_SECRET, 0, RFC_HOTP[1])).toBe(false);
    expect(totpMatches(RFC_SECRET, STEP, RFC_HOTP[0])).toBe(false);
  });

  it("rejects a wrong-length code instead of throwing (timingSafeEqual length guard)", () => {
    expect(totpMatches(RFC_SECRET, 0, RFC_HOTP[0].slice(0, 5))).toBe(false);
    expect(totpMatches(RFC_SECRET, 0, RFC_HOTP[0] + "0")).toBe(false);
    expect(totpMatches(RFC_SECRET, 0, "")).toBe(false);
  });

  it("rejects the right code for a different secret", () => {
    expect(totpMatches("JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP", 0, RFC_HOTP[0])).toBe(false);
  });
});

describe("verifyTotp replay window", () => {
  let now = 0;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-11T12:00:00Z"));
    now = Math.floor(Date.now() / 1000);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("accepts the current step", () => {
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, now))).toBe(true);
  });

  it("accepts the previous and next step but rejects two steps out", () => {
    const previous = totpAt(RFC_SECRET, now - STEP);
    const next = totpAt(RFC_SECRET, now + STEP);
    const tooOld = totpAt(RFC_SECRET, now - 2 * STEP);
    const tooNew = totpAt(RFC_SECRET, now + 2 * STEP);

    expect(verifyTotp(RFC_SECRET, previous)).toBe(true);
    expect(verifyTotp(RFC_SECRET, next)).toBe(true);
    expect(verifyTotp(RFC_SECRET, tooOld)).toBe(false);
    expect(verifyTotp(RFC_SECRET, tooNew)).toBe(false);
  });

  it("narrows to the current step when window is 0", () => {
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, now - STEP), 0)).toBe(false);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, now), 0)).toBe(true);
  });

  it("widens to +/-2 steps when window is 2", () => {
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, now - 2 * STEP), 2)).toBe(true);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, now + 2 * STEP), 2)).toBe(true);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, now + 3 * STEP), 2)).toBe(false);
  });

  it("strips whitespace before matching", () => {
    const code = totpAt(RFC_SECRET, now);
    expect(verifyTotp(RFC_SECRET, ` ${code.slice(0, 3)} ${code.slice(3)} `)).toBe(true);
  });

  it("rejects malformed input without reaching the HMAC", () => {
    expect(verifyTotp(RFC_SECRET, "")).toBe(false);
    expect(verifyTotp(RFC_SECRET, "12345")).toBe(false);
    expect(verifyTotp(RFC_SECRET, "1234567")).toBe(false);
    expect(verifyTotp(RFC_SECRET, "abcdef")).toBe(false);
    expect(verifyTotp(RFC_SECRET, "12 34 56 78")).toBe(false);
    expect(verifyTotp(RFC_SECRET, "12345a")).toBe(false);
  });

  it("rejects a code minted from a different secret", () => {
    expect(verifyTotp("JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP", totpAt(RFC_SECRET, now))).toBe(false);
  });
});

describe("secret handling", () => {
  it("generates 32 base32 characters and does not repeat", () => {
    const a = generateSecret();
    const b = generateSecret();
    expect(a).toHaveLength(32);
    expect(a).toMatch(/^[A-Z2-7]{32}$/);
    expect(a).not.toBe(b);
  });

  it("validates base32 secrets the same way it decodes them", () => {
    expect(isTotpSecretValid(generateSecret())).toBe(true);
    expect(isTotpSecretValid(RFC_SECRET.toLowerCase())).toBe(true);
    expect(isTotpSecretValid(`${RFC_SECRET}======`)).toBe(true);
    expect(isTotpSecretValid("not base32 0189")).toBe(false);
    expect(isTotpSecretValid("1111111111111111")).toBe(false);
  });

  it("builds a scannable otpauth URI for the account", () => {
    const uri = otpauthUri(RFC_SECRET, "a+b@example.com");
    expect(uri.startsWith("otpauth://totp/")).toBe(true);
    expect(uri).toContain("issuer=Getnayi&");
    expect(uri).toContain("digits=6");
    expect(uri).toContain("period=30");
    expect(uri).toContain("algorithm=SHA1");
    expect(decodeURIComponent(uri.split("/").pop()!.split("?")[0])).toBe("Getnayi:a+b@example.com");
    expect(uri).toContain(`secret=${RFC_SECRET}`);
  });

  // The admin panel shares this implementation and brands its authenticator
  // entry differently, so the issuer must be the ONLY thing that differs.
  it("brands the otpauth URI for the admin app via the issuer parameter", () => {
    const uri = otpauthUri(RFC_SECRET, "ops@example.com", "Getnayi Admin");
    expect(uri.startsWith("otpauth://totp/")).toBe(true);
    expect(uri).toContain("issuer=Getnayi%20Admin&");
    expect(uri).toContain("digits=6");
    expect(uri).toContain("period=30");
    expect(uri).toContain("algorithm=SHA1");
    expect(decodeURIComponent(uri.split("/").pop()!.split("?")[0])).toBe("Getnayi Admin:ops@example.com");
  });
});