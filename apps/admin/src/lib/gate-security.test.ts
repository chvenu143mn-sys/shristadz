import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GATE_COOKIE,
  GATE_TICKET_TTL_SECONDS,
  IDLE_COOKIE,
  IDLE_TIMEOUT_DEFAULT_SECONDS,
  MFA_COOKIE,
  MFA_COOKIE_TTL_SECONDS,
  MFA_PENDING_COOKIE,
  MFA_PENDING_TTL_SECONDS,
  SESSION_COOKIE_NAMES,
  constantTimeEqual,
  idleTimeoutMs,
  isAdminRole,
  sha256Hex,
  signGateTicket,
  signMfaPayload,
  signUnlockToken,
  verifyGateTicket,
  verifyMfaTicket,
  verifySignedParts,
} from "./gate-security";

const SECRET = "test-admin-access-key";
const USER = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const OTHER_USER = "9c858901-8a57-4791-81fe-4c455b099bc9";
const UA = "Mozilla/5.0 (test)";

beforeEach(() => {
  vi.stubEnv("ADMIN_ACCESS_KEY", SECRET);
  vi.stubEnv("NODE_ENV", "development");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function nowPlus(seconds: number): number {
  return Math.floor(Date.now() / 1000) + seconds;
}

/** node:crypto HMAC — proves the WebCrypto impl interoperates with the old one. */
function nodeSign(key: string, payload: string): string {
  return createHmac("sha256", key).update(payload).digest("hex");
}

describe("cookie name constants", () => {
  it("exposes the canonical names", () => {
    expect(GATE_COOKIE).toBe("gn_admin_gate");
    expect(MFA_COOKIE).toBe("gn_admin_mfa");
    expect(MFA_PENDING_COOKIE).toBe("gn_admin_mfa_pending");
    expect(IDLE_COOKIE).toBe("gn_admin_last_active");
    expect(SESSION_COOKIE_NAMES).toContain(GATE_COOKIE);
    expect(SESSION_COOKIE_NAMES).toContain(MFA_COOKIE);
    expect(SESSION_COOKIE_NAMES).toContain(MFA_PENDING_COOKIE);
    expect(SESSION_COOKIE_NAMES).toContain(IDLE_COOKIE);
  });
});

describe("gate ticket", () => {
  it("round-trips: signed with one UA, verified with the same UA", async () => {
    const uaHash = await sha256Hex(UA);
    const ticket = await signGateTicket(uaHash, nowPlus(GATE_TICKET_TTL_SECONDS));
    await expect(verifyGateTicket(ticket, UA)).resolves.toBe(true);
  });

  it("rejects a ticket presented with a different user agent", async () => {
    const uaHash = await sha256Hex(UA);
    const ticket = await signGateTicket(uaHash, nowPlus(GATE_TICKET_TTL_SECONDS));
    await expect(verifyGateTicket(ticket, "Mozilla/5.0 (other)")).resolves.toBe(false);
  });

  it("rejects a tampered signature", async () => {
    const uaHash = await sha256Hex(UA);
    const ticket = await signGateTicket(uaHash, nowPlus(GATE_TICKET_TTL_SECONDS));
    const [exp, hash, sig] = ticket.split(".");
    const tampered = [exp, hash, sig === "a" ? "b" : "a"].join(".");
    await expect(verifyGateTicket(tampered, UA)).resolves.toBe(false);
  });

  it("rejects an expired ticket", async () => {
    const uaHash = await sha256Hex(UA);
    const ticket = await signGateTicket(uaHash, nowPlus(-1));
    await expect(verifyGateTicket(ticket, UA)).resolves.toBe(false);
  });

  it("rejects malformed tickets", async () => {
    await expect(verifyGateTicket("a.b", UA)).resolves.toBe(false);
    await expect(verifyGateTicket("a.b.c.d", UA)).resolves.toBe(false);
    await expect(verifyGateTicket("exp.nope.sig", UA)).resolves.toBe(false);
  });

  it("matches node:crypto output (cross-implementation)", async () => {
    const uaHash = await sha256Hex(UA);
    const exp = nowPlus(GATE_TICKET_TTL_SECONDS);
    const ticket = await signGateTicket(uaHash, exp);
    const expectedSig = nodeSign(SECRET, `${exp}.${uaHash}`);
    expect(ticket).toBe(`${exp}.${uaHash}.${expectedSig}`);
    await expect(verifyGateTicket(ticket, UA)).resolves.toBe(true);
  });
});

describe("unlock token", () => {
  it("signs deterministically and differs from the gate ticket scheme", async () => {
    const a = await signUnlockToken(SECRET, 123, "nonce", "hash");
    const b = await signUnlockToken(SECRET, 123, "nonce", "hash");
    expect(a).toBe(b);
    expect(a).not.toBe(await signUnlockToken(SECRET, 124, "nonce", "hash"));
  });
});

describe("MFA verified cookie", () => {
  it("round-trips via verifyMfaTicket", async () => {
    const cookie = await signMfaPayload(USER, nowPlus(MFA_COOKIE_TTL_SECONDS));
    await expect(verifyMfaTicket(cookie, USER)).resolves.toBe(true);
  });

  it("rejects a different user", async () => {
    const cookie = await signMfaPayload(USER, nowPlus(MFA_COOKIE_TTL_SECONDS));
    await expect(verifyMfaTicket(cookie, OTHER_USER)).resolves.toBe(false);
  });

  it("rejects an expired cookie", async () => {
    const cookie = await signMfaPayload(USER, nowPlus(-1));
    await expect(verifyMfaTicket(cookie, USER)).resolves.toBe(false);
  });

  it("accepts a cookie forged with node:crypto (cross-implementation)", async () => {
    const exp = nowPlus(300);
    const forged = `${USER}.${exp}.${nodeSign(SECRET, `${USER}.${exp}`)}`;
    await expect(verifyMfaTicket(forged, USER)).resolves.toBe(true);
  });
});

describe("verifySignedParts", () => {
  it("returns parts for a valid signed value", async () => {
    const value = await signMfaPayload(USER, nowPlus(300));
    const parts = await verifySignedParts(value, 3);
    expect(parts).not.toBeNull();
    expect(parts![0]).toBe(USER);
  });

  it("rejects tampered values and wrong part counts", async () => {
    const value = await signMfaPayload(USER, nowPlus(300));
    const [u, exp, sig] = value.split(".");
    await expect(verifySignedParts([u, exp, sig === "a" ? "b" : "a"].join("."), 3)).resolves.toBeNull();
    await expect(verifySignedParts(value, 2)).resolves.toBeNull();
    await expect(verifySignedParts("a.b", 3)).resolves.toBeNull();
  });

  it("preserves payloads that contain dots", async () => {
    const payload = "user.name.123";
    const sig = nodeSign(SECRET, payload);
    const parts = await verifySignedParts(`${payload}.${sig}`, 4);
    expect(parts).not.toBeNull();
    expect(parts!.join(".")).toBe(payload);
  });
});

describe("constantTimeEqual", () => {
  it("compares in constant shape and rejects length mismatch", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(constantTimeEqual("abc", "ab")).toBe(false);
  });
});

describe("isAdminRole", () => {
  it("accepts isAdmin true or role ADMIN", () => {
    expect(isAdminRole({ isAdmin: true, role: "USER" })).toBe(true);
    expect(isAdminRole({ isAdmin: false, role: "ADMIN" })).toBe(true);
    expect(isAdminRole({ role: "ADMIN" })).toBe(true);
  });

  it("rejects everything else", () => {
    expect(isAdminRole({ isAdmin: false, role: "CREATOR" })).toBe(false);
    expect(isAdminRole({ role: "USER" })).toBe(false);
    expect(isAdminRole(null)).toBe(false);
    expect(isAdminRole(undefined)).toBe(false);
    expect(isAdminRole({})).toBe(false);
  });
});

describe("idleTimeoutMs", () => {
  it("defaults to 8h and honors the env", () => {
    expect(idleTimeoutMs(undefined)).toBe(IDLE_TIMEOUT_DEFAULT_SECONDS * 1000);
    expect(idleTimeoutMs("60")).toBe(60_000);
    expect(idleTimeoutMs("bogus")).toBe(IDLE_TIMEOUT_DEFAULT_SECONDS * 1000);
  });
});

describe("TTL constants", () => {
  it("keeps the documented durations", () => {
    expect(GATE_TICKET_TTL_SECONDS).toBe(24 * 60 * 60);
    expect(MFA_PENDING_TTL_SECONDS).toBe(5 * 60);
    expect(MFA_COOKIE_TTL_SECONDS).toBe(60 * 60 * 24 * 30);
  });
});
