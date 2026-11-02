import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MFA_COOKIE_BASE,
  MFA_NOT_REQUIRED_TTL_SECONDS,
  mintNotRequiredTicket,
  mintTicket,
  verifyNotRequiredTicket,
  verifyTicket,
} from "./mfa-ticket";

const SECRET = "test-mfa-signing-secret-value";
const USER = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const OTHER_USER = "9c858901-8a57-4791-81fe-4c455b099bc9";

async function hmacHex(key: string, message: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Re-sign an arbitrary payload so only the field under test is wrong. */
async function forge(payload: string, key = SECRET): Promise<string> {
  return `${payload}.${await hmacHex(key, payload)}`;
}

describe("mintTicket / verifyTicket round trip", () => {
  beforeEach(() => {
    vi.stubEnv("MFA_SIGNING_SECRET", SECRET);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns the userId the ticket was minted for", async () => {
    const ticket = await mintTicket(USER, 300);
    expect(ticket.split(".")).toHaveLength(3);
    await expect(verifyTicket(ticket)).resolves.toBe(USER);
  });

  it("binds the signature to the user id, so another account's ticket cannot be swapped in", async () => {
    const ticket = await mintTicket(OTHER_USER, 300);
    await expect(verifyTicket(ticket, USER)).resolves.toBeNull();
    await expect(verifyTicket(ticket, OTHER_USER)).resolves.toBe(OTHER_USER);
  });

  it("accepts the exact account it is presented with and nothing else", async () => {
    const ticket = await mintTicket(USER, 300);
    await expect(verifyTicket(ticket, USER)).resolves.toBe(USER);
    await expect(verifyTicket(ticket, undefined)).resolves.toBe(USER);
  });

  it("rejects a ticket signed with a different secret", async () => {
    const ticket = await forge(`${USER}.${Math.floor(Date.now() / 1000) + 300}`, "attacker-secret");
    await expect(verifyTicket(ticket)).resolves.toBeNull();
  });

  it("fails closed on a signature minted under a rotated key", async () => {
    const ticket = await mintTicket(USER, 300);
    vi.stubEnv("MFA_SIGNING_SECRET", "rotated-secret");
    await expect(verifyTicket(ticket)).resolves.toBeNull();
  });
});

describe("verifyTicket rejection cases", () => {
  beforeEach(() => {
    vi.stubEnv("MFA_SIGNING_SECRET", SECRET);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects a tampered payload  -  the signature covers userId AND expiry", async () => {
    const ticket = await mintTicket(USER, 300);
    const [id, exp, sig] = ticket.split(".");
    await expect(verifyTicket(`${OTHER_USER}.${exp}.${sig}`)).resolves.toBeNull();
    await expect(verifyTicket(`${id}.${Number(exp) + 86_400}.${sig}`)).resolves.toBeNull();
    await expect(verifyTicket(`${id}.${exp}.${sig.slice(0, -1)}${sig.endsWith("0") ? "1" : "0"}`)).resolves.toBeNull();
  });

  it("rejects an expired ticket and accepts one still inside its window", async () => {
    const expired = await forge(`${USER}.${Math.floor(Date.now() / 1000) - 1}`);
    const live = await forge(`${USER}.${Math.floor(Date.now() / 1000) + 60}`);
    await expect(verifyTicket(expired)).resolves.toBeNull();
    await expect(verifyTicket(live)).resolves.toBe(USER);
  });

  it("rejects a ticket whose TTL has already elapsed at mint time", async () => {
    await expect(verifyTicket(await mintTicket(USER, 0))).resolves.toBeNull();
    await expect(verifyTicket(await mintTicket(USER, -60))).resolves.toBeNull();
  });

  it("rejects a non-UUID userId even when correctly signed", async () => {
    const forged = await forge(`not-a-uuid.${Math.floor(Date.now() / 1000) + 300}`);
    await expect(verifyTicket(forged)).resolves.toBeNull();
    await expect(verifyTicket(await forge(`12345.${Math.floor(Date.now() / 1000) + 300}`))).resolves.toBeNull();
  });

  it("accepts only v4-shaped ids, so a v1 id is rejected too", async () => {
    const exp = Math.floor(Date.now() / 1000) + 300;
    await expect(verifyTicket(await forge(`3f2504e0-4f89-11d3-9a0c-0305e82c3301.${exp}`))).resolves.toBeNull();
    await expect(verifyTicket(await forge(`3f2504e0-4f89-41d3-ca0c-0305e82c3301.${exp}`))).resolves.toBeNull();
  });

  it("accepts a UUID with or without hyphens", async () => {
    const exp = Math.floor(Date.now() / 1000) + 300;
    await expect(verifyTicket(await forge(`${USER}.${exp}`))).resolves.toBe(USER);
    await expect(verifyTicket(await forge(`${USER.replace(/-/g, "")}.${exp}`))).resolves.toBe(
      USER.replace(/-/g, "")
    );
  });

  it("rejects empty, missing and malformed tickets without throwing", async () => {
    await expect(verifyTicket(undefined)).resolves.toBeNull();
    await expect(verifyTicket(null)).resolves.toBeNull();
    await expect(verifyTicket("")).resolves.toBeNull();
    await expect(verifyTicket("a.b")).resolves.toBeNull();
    await expect(verifyTicket("a.b.c.d")).resolves.toBeNull();
    await expect(verifyTicket(`.${Math.floor(Date.now() / 1000) + 300}.${"0".repeat(64)}`)).resolves.toBeNull();
    await expect(verifyTicket(`${USER}.notanumber.${"0".repeat(64)}`)).resolves.toBeNull();
  });

  it("refuses to verify at all in production without a configured secret", async () => {
    const ticket = await mintTicket(USER, 300);
    vi.stubEnv("MFA_SIGNING_SECRET", "");
    vi.stubEnv("NODE_ENV", "production");
    await expect(verifyTicket(ticket)).rejects.toThrow(/MFA_SIGNING_SECRET/);
  });

  it("uses a fixed development fallback outside production", async () => {
    vi.stubEnv("MFA_SIGNING_SECRET", "");
    vi.stubEnv("NODE_ENV", "development");
    const ticket = await mintTicket(USER, 300);
    const [, , sig] = ticket.split(".");
    expect(sig).toBe(
      await hmacHex("dev-mfa-signing-key", `${USER}.${ticket.split(".")[1]}`)
    );
  });
});

describe("no-second-factor proof is bound to (sub, iat)", () => {
  const IAT = 1_760_000_000;

  beforeEach(() => {
    vi.stubEnv("MFA_SIGNING_SECRET", SECRET);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("verifies only for the session it was minted for", async () => {
    const ticket = await mintNotRequiredTicket(MFA_NOT_REQUIRED_TTL_SECONDS, USER, IAT);
    await expect(verifyNotRequiredTicket(ticket, USER, IAT)).resolves.toBe(true);
  });

  it("fails when the access token is refreshed (iat moves)", async () => {
    const ticket = await mintNotRequiredTicket(MFA_NOT_REQUIRED_TTL_SECONDS, USER, IAT);
    await expect(verifyNotRequiredTicket(ticket, USER, IAT + 1)).resolves.toBe(false);
  });

  it("fails for a different account in the same browser", async () => {
    const ticket = await mintNotRequiredTicket(MFA_NOT_REQUIRED_TTL_SECONDS, USER, IAT);
    await expect(verifyNotRequiredTicket(ticket, OTHER_USER, IAT)).resolves.toBe(false);
  });

  it("cannot be replayed as a PENDING or VERIFIED ticket", async () => {
    const ticket = await mintNotRequiredTicket(MFA_NOT_REQUIRED_TTL_SECONDS, USER, IAT);
    const parts = ticket.split(".");
    await expect(verifyTicket(ticket)).resolves.toBeNull();
    await expect(verifyTicket(`${parts[1]}.${parts[1]}.${parts[2]}`)).resolves.toBeNull();
  });

  it("rejects a tampered or expired proof", async () => {
    const live = await mintNotRequiredTicket(MFA_NOT_REQUIRED_TTL_SECONDS, USER, IAT);
    const expired = await mintNotRequiredTicket(0, USER, IAT);
    await expect(verifyNotRequiredTicket(`${live}0`, USER, IAT)).resolves.toBe(false);
    await expect(verifyNotRequiredTicket(expired, USER, IAT)).resolves.toBe(false);
  });

  it("rejects empty, missing and malformed proofs", async () => {
    await expect(verifyNotRequiredTicket(undefined, USER, IAT)).resolves.toBe(false);
    await expect(verifyNotRequiredTicket("", USER, IAT)).resolves.toBe(false);
    await expect(verifyNotRequiredTicket("none.123", USER, IAT)).resolves.toBe(false);
    await expect(verifyNotRequiredTicket(`${USER}.123.${"0".repeat(64)}`, USER, IAT)).resolves.toBe(false);
  });

  it("fails closed in production without a configured secret", async () => {
    const ticket = await mintNotRequiredTicket(MFA_NOT_REQUIRED_TTL_SECONDS, USER, IAT);
    vi.stubEnv("MFA_SIGNING_SECRET", "");
    vi.stubEnv("NODE_ENV", "production");
    await expect(verifyNotRequiredTicket(ticket, USER, IAT)).rejects.toThrow(/MFA_SIGNING_SECRET/);
  });
});

describe("cookie contract", () => {
  it("keeps the ticket cookies httpOnly and same-site", () => {
    expect(MFA_COOKIE_BASE.httpOnly).toBe(true);
    expect(MFA_COOKIE_BASE.sameSite).toBe("lax");
    expect(MFA_COOKIE_BASE.path).toBe("/");
    expect(MFA_COOKIE_BASE.secure).toBe(process.env.NODE_ENV === "production");
  });
});