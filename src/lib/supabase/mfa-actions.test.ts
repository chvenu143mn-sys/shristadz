import { describe, it, expect, vi, beforeEach } from "vitest";
import { verifyMfaChallenge, sendEmailMfaCode } from "./mfa-actions";
import { hashRecoveryCode } from "@/lib/recovery-codes";
import type { AuthResult } from "@/lib/supabase/actions";

type Stored = { h: string; usedAt: string | null }[];

const mocks = vi.hoisted(() => ({
  pendingUserId: "user-1" as string | null,
  stored: [] as Stored,
  updateData: [] as { id: string }[],
  updateError: null as { message: string } | null,
  eqCalls: [] as [string, unknown][],
  updatePayload: null as { totpRecoveryCodes: Stored } | null,
  clearCalls: 0,
  issueCalls: 0,
  rateLimitOk: true,
  events: [] as [string, string, Record<string, unknown>][],
}));

vi.mock("next/headers", () => ({
  headers: async () => ({}),
}));

vi.mock("next/cache", () => ({
  revalidatePath: () => {},
}));

vi.mock("@/lib/rate-limit", () => ({
  ipKeyFromHeaders: () => "test-ip",
  rateLimit: async () => ({ ok: mocks.rateLimitOk }),
}));

vi.mock("@/lib/security-log", () => ({
  logSecurityEvent: async (
    type: string,
    scope: string,
    key: string,
    detail: Record<string, unknown> = {}
  ) => {
    mocks.events.push([type, key, detail]);
  },
}));

vi.mock("@/lib/mfa-session", () => ({
  readPendingMfaSession: async () => mocks.pendingUserId,
  clearPendingMfaSession: async () => {
    mocks.clearCalls += 1;
  },
  issueVerifiedMfaSession: async () => {
    mocks.issueCalls += 1;
  },
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: mocks.pendingUserId, email: "user@example.com" } },
      }),
      verifyOtp: async () => {
        throw new Error("verifyOtp must not run when email OTP is disabled");
      },
      signInWithOtp: async () => ({ data: {}, error: null }),
    },
    rpc: async () => ({ data: [{ totpEnabled: false, emailOtpEnabled: false }] }),
    from: (table: string) => {
      if (table !== "User") throw new Error(`unexpected table ${table}`);
      return {
        select: (sel: string) => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: sel === "totpRecoveryCodes" ? { totpRecoveryCodes: mocks.stored } : null,
            }),
          }),
        }),
        update: (payload: { totpRecoveryCodes: Stored }) => {
          mocks.updatePayload = payload;
          return {
            eq: (col: string, val: unknown) => {
              mocks.eqCalls.push([col, val]);
              return {
                eq: (col2: string, val2: unknown) => {
                  mocks.eqCalls.push([col2, val2]);
                  return {
                    select: async () => ({ data: mocks.updateData, error: mocks.updateError }),
                  };
                },
              };
            },
          };
        },
      };
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table !== "User") throw new Error(`unexpected table ${table}`);
      return {
        update: (payload: { totpRecoveryCodes: Stored }) => {
          mocks.updatePayload = payload;
          return {
            eq: (col: string, val: unknown) => {
              mocks.eqCalls.push([col, val]);
              return {
                eq: (col2: string, val2: unknown) => {
                  mocks.eqCalls.push([col2, val2]);
                  return {
                    select: async () => ({ data: mocks.updateData, error: mocks.updateError }),
                  };
                },
              };
            },
          };
        },
      };
    },
  }),
}));

function makeForm(pairs: [string, string][]): FormData {
  const fd = new FormData();
  for (const [k, v] of pairs) fd.append(k, v);
  return fd;
}

beforeEach(() => {
  mocks.pendingUserId = "user-1";
  mocks.stored = [];
  mocks.updateData = [];
  mocks.updateError = null;
  mocks.eqCalls = [];
  mocks.updatePayload = null;
  mocks.clearCalls = 0;
  mocks.issueCalls = 0;
  mocks.rateLimitOk = true;
  mocks.events = [];
});

describe("verifyMfaChallenge recovery codes (SEC-07)", () => {
  it("consumes an unused code when the compare-and-swap matches", async () => {
    const code = "ABCD1234";
    mocks.stored = [{ h: hashRecoveryCode(code), usedAt: null }];
    mocks.updateData = [{ id: "user-1" }];

    const result = await verifyMfaChallenge({} as AuthResult, makeForm([
      ["code", code],
      ["redirect", "/feed"],
    ]));

    expect(result).toEqual({ success: true, redirectTo: "/feed" });
    expect(mocks.issueCalls).toBe(1);
    expect(mocks.events).toEqual([["new_device_login", "user-1", expect.anything()]]);
    expect(mocks.eqCalls).toEqual([
      ["id", "user-1"],
      ["totpRecoveryCodes", JSON.stringify(mocks.stored)],
    ]);
    expect(mocks.updatePayload?.totpRecoveryCodes[0].usedAt).toBeTruthy();
  });

  it("rejects the code when a concurrent request already consumed it (zero-row CAS)", async () => {
    const code = "ABCD1234";
    mocks.stored = [{ h: hashRecoveryCode(code), usedAt: null }];
    mocks.updateData = [];

    const result = await verifyMfaChallenge({} as AuthResult, makeForm([
      ["code", code],
      ["redirect", "/feed"],
    ]));

    expect(result.error).toBe("That code isn't valid. Try again.");
    expect(result.success).toBeUndefined();
    expect(mocks.issueCalls).toBe(0);
    expect(mocks.clearCalls).toBe(0);
    expect(mocks.events).toEqual([
      ["mfa_verify_failed", "user-1", expect.objectContaining({ kind: "recovery" })],
    ]);
  });

  it("rejects an already-used code without issuing an update", async () => {
    const code = "ABCD1234";
    mocks.stored = [{ h: hashRecoveryCode(code), usedAt: "2026-09-30T00:00:00+00:00" }];

    const result = await verifyMfaChallenge({} as AuthResult, makeForm([
      ["code", code],
      ["redirect", "/feed"],
    ]));

    expect(result.error).toBe("That code isn't valid. Try again.");
    expect(mocks.eqCalls).toHaveLength(0);
    expect(mocks.issueCalls).toBe(0);
  });

  it("rejects a code shorter than 6 characters before touching the database", async () => {
    const result = await verifyMfaChallenge({} as AuthResult, makeForm([
      ["code", "abc"],
      ["redirect", "/feed"],
    ]));

    expect(result.error).toBe("Enter the 6-digit code.");
    expect(mocks.eqCalls).toHaveLength(0);
    expect(mocks.issueCalls).toBe(0);
    expect(mocks.events).toHaveLength(0);
  });
});

describe("verifyMfaChallenge telemetry", () => {
  it("logs mfa_verify_failed with an otp-shape hint when nothing accepts a 6-digit code", async () => {
    mocks.stored = [{ h: "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff", usedAt: null }];

    const result = await verifyMfaChallenge({} as AuthResult, makeForm([
      ["code", "000000"],
      ["redirect", "/feed"],
    ]));

    expect(result.error).toBe("That code isn't valid. Try again.");
    expect(mocks.events).toEqual([
      ["mfa_verify_failed", "user-1", expect.objectContaining({ kind: "otp" })],
    ]);
    expect(mocks.events[0][2].at).toBeTruthy();
  });

  it("logs rate_limit_blocked (mfa_verify) when the verifier is locked out", async () => {
    mocks.rateLimitOk = false;

    const result = await verifyMfaChallenge({} as AuthResult, makeForm([
      ["code", "000000"],
      ["redirect", "/feed"],
    ]));

    expect(result.error).toBe("Too many attempts. Wait a few minutes and try again.");
    expect(mocks.events).toEqual([
      ["rate_limit_blocked", "user-1", { action: "mfa_verify" }],
    ]);
    expect(mocks.eqCalls).toHaveLength(0);
    expect(mocks.issueCalls).toBe(0);
  });

  it("logs rate_limit_blocked (mfa_code_send) when code sends are locked out", async () => {
    mocks.rateLimitOk = false;

    const result = await sendEmailMfaCode();

    expect(result.error).toBe("Too many codes requested. Wait a few minutes and try again.");
    expect(mocks.events).toEqual([
      ["rate_limit_blocked", "user-1", { action: "mfa_code_send" }],
    ]);
  });
});
