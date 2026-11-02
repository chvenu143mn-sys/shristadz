import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const jar = new Map<string, string>();
  return {
    jar,
    store: {
      get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
      set: (name: string, value: string) => {
        jar.set(name, value);
      },
      delete: (name: string) => {
        jar.delete(name);
      },
    },
  };
});

vi.mock("next/headers", () => ({ cookies: async () => h.store }));

import {
  MFA_COOKIE,
  MFA_PENDING_COOKIE,
  clearPendingMfaCookie,
  issueMfaCookie,
  issuePendingMfaCookie,
  readMfaCookie,
  readPendingMfaCookie,
} from "./mfa-session";

const SECRET = "test-admin-access-key";
const USER = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const OTHER_USER = "9c858901-8a57-4791-81fe-4c455b099bc9";

function sign(payload: string): string {
  return createHmac("sha256", SECRET).update(payload).digest("hex");
}

function forge(payload: string): string {
  return `${payload}.${sign(payload)}`;
}

function put(name: string, value: string) {
  h.jar.set(name, value);
}

function nowPlus(seconds: number): number {
  return Math.floor(Date.now() / 1000) + seconds;
}

beforeEach(() => {
  h.jar.clear();
  vi.stubEnv("ADMIN_ACCESS_KEY", SECRET);
  vi.stubEnv("NODE_ENV", "development");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("pending MFA ticket", () => {
  it("mints a signed ticket and reads the user back out of it", async () => {
    await issuePendingMfaCookie(USER);
    const raw = h.jar.get(MFA_PENDING_COOKIE)!;
    expect(raw.split(".")).toHaveLength(3);
    await expect(readPendingMfaCookie()).resolves.toEqual({
      userId: USER,
      expiresAt: Number(raw.split(".")[1]),
    });
  });

  it("expires after the five-minute TTL", async () => {
    put(MFA_PENDING_COOKIE, forge(`${USER}.${nowPlus(-1)}`));
    await expect(readPendingMfaCookie()).resolves.toBeNull();

    const live = nowPlus(60);
    put(MFA_PENDING_COOKIE, forge(`${USER}.${live}`));
    await expect(readPendingMfaCookie()).resolves.toEqual({ userId: USER, expiresAt: live });
  });

  it("rejects a tampered signature", async () => {
    put(MFA_PENDING_COOKIE, `${forge(`${USER}.${nowPlus(300)}`)}0`);
    await expect(readPendingMfaCookie()).resolves.toBeNull();
  });

  it("is scoped to one account: the signature covers the user id", async () => {
    const ticket = forge(`${USER}.${nowPlus(300)}`);
    const [, exp, sig] = ticket.split(".");
    put(MFA_PENDING_COOKIE, `${OTHER_USER}.${exp}.${sig}`);
    await expect(readPendingMfaCookie()).resolves.toBeNull();
  });

  it("fails closed after the signing key rotates", async () => {
    put(MFA_PENDING_COOKIE, forge(`${USER}.${nowPlus(300)}`));
    vi.stubEnv("ADMIN_ACCESS_KEY", "rotated-admin-access-key");
    await expect(readPendingMfaCookie()).resolves.toBeNull();
  });

  it("rejects missing, short and malformed cookies without throwing", async () => {
    h.jar.delete(MFA_PENDING_COOKIE);
    await expect(readPendingMfaCookie()).resolves.toBeNull();

    for (const bad of ["", "a.b", "a.b.c.d", `${USER}.nope.${sign(`${USER}.nope`)}`]) {
      put(MFA_PENDING_COOKIE, bad);
      await expect(readPendingMfaCookie()).resolves.toBeNull();
    }
  });

  it("refuses to sign or read in production without ADMIN_ACCESS_KEY", async () => {
    vi.stubEnv("ADMIN_ACCESS_KEY", "");
    vi.stubEnv("NODE_ENV", "production");
    await expect(issuePendingMfaCookie(USER)).rejects.toThrow(/ADMIN_ACCESS_KEY/);

    put(MFA_PENDING_COOKIE, forge(`${USER}.${nowPlus(300)}`));
    await expect(readPendingMfaCookie()).rejects.toThrow(/ADMIN_ACCESS_KEY/);
  });

  it("clears the pending cookie", async () => {
    await issuePendingMfaCookie(USER);
    await clearPendingMfaCookie();
    await expect(readPendingMfaCookie()).resolves.toBeNull();
  });

  it("KNOWN GAP: has no userId format check, unlike src/lib/mfa-ticket.ts", async () => {
    const exp = nowPlus(300);
    put(MFA_PENDING_COOKIE, forge(`not-a-uuid.${exp}`));
    await expect(readPendingMfaCookie()).resolves.toEqual({ userId: "not-a-uuid", expiresAt: exp });
  });
});

describe("verified MFA cookie", () => {
  it("mints a signed cookie and reads the user back out of it", async () => {
    await issueMfaCookie(USER);
    expect(h.jar.get(MFA_COOKIE)!.split(".")).toHaveLength(3);
    await expect(readMfaCookie()).resolves.toBe(USER);
  });

  it("survives a twenty-nine-day-old cookie and rejects a stale one", async () => {
    put(MFA_COOKIE, forge(`${USER}.${nowPlus(60 * 60 * 24 * 29)}`));
    await expect(readMfaCookie()).resolves.toBe(USER);

    put(MFA_COOKIE, forge(`${USER}.${nowPlus(-1)}`));
    await expect(readMfaCookie()).resolves.toBeNull();
  });

  it("rejects a tampered, malformed or missing cookie", async () => {
    put(MFA_COOKIE, `${forge(`${USER}.${nowPlus(300)}`)}0`);
    await expect(readMfaCookie()).resolves.toBeNull();

    put(MFA_COOKIE, "a.b");
    await expect(readMfaCookie()).resolves.toBeNull();

    h.jar.delete(MFA_COOKIE);
    await expect(readMfaCookie()).resolves.toBeNull();
  });

  it("uses its own cookie name, distinct from the pending ticket", async () => {
    expect(MFA_COOKIE).toBe("gn_admin_mfa");
    expect(MFA_PENDING_COOKIE).toBe("gn_admin_mfa_pending");
    expect(MFA_COOKIE).not.toBe(MFA_PENDING_COOKIE);
  });

  it("KNOWN GAP: has no userId format check, unlike src/lib/mfa-ticket.ts", async () => {
    put(MFA_COOKIE, forge(`not-a-uuid.${nowPlus(300)}`));
    await expect(readMfaCookie()).resolves.toBe("not-a-uuid");
  });
});