import { describe, expect, it, vi, beforeEach } from "vitest";

/**
 * getFlowState starts get_my_flow_state / get_my_mfa_state in the same tick as the
 * GoTrue verification, because neither RPC takes an argument and both scope
 * themselves with auth.uid() inside SQL. That means an UNAUTHENTICATED request can
 * now put two RPCs on the wire before anything has proved who it is.
 *
 * These tests pin the two properties that make that safe:
 *   1. no session cookie  -> nothing is sent at all (a guest pays zero queries);
 *   2. any request whose verification fails -> the speculative results are never
 *      read, and the return value is UNAUTHENTICATED even when the RPC handed
 *      back a fully-populated ADMIN row.
 */

// React cache(): request-scoped memo, pass-through with no dispatcher.
vi.mock("react", () => ({
  cache:
    (fn: (...a: unknown[]) => unknown) =>
    (...args: unknown[]) => {
      const req = (globalThis as { __REQ__?: { memo: Map<unknown, Map<unknown, unknown>> } }).__REQ__;
      if (!req) return fn(...args);
      let m = req.memo.get(fn);
      if (!m) {
        m = new Map();
        req.memo.set(fn, m);
      }
      if (!m.has(args[0])) m.set(args[0], fn(...args));
      return m.get(args[0]);
    },
}));

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  getUser: vi.fn(),
  refreshSession: vi.fn(),
  rpc: vi.fn(),
  cookiesGetAll: vi.fn(() => [] as { name: string; value: string }[]),
  headersGet: vi.fn(() => null as string | null),
  readVerifiedMfaSession: vi.fn(async () => true),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: h.cookiesGetAll, get: () => undefined, set: () => {} }),
  // getFlowState reads the internal timing flag from headers(); absent here, so
  // timing stays off in tests exactly as it is for a normal request.
  headers: async () => ({ get: h.headersGet }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({ auth: { getUser: h.getUser, refreshSession: h.refreshSession }, rpc: h.rpc })),
}));
vi.mock("@/lib/mfa-session", () => ({ readVerifiedMfaSession: h.readVerifiedMfaSession }));
vi.mock("@/lib/entitlements", () => ({
  getRemainingVideoQuota: vi.fn(async () => ({ used: 0, limit: 4, remaining: 4 })),
  // The usage-counter read is issued in parallel with the flow RPC and the
  // LIMIT is applied afterwards, so the mock exposes the raw used-count.
  readVideoUploadUsage: vi.fn(async () => 0),
  entitlementsFor: vi.fn(() => ({ videoLimit: 4 })),
  hasCreatorCapability: vi.fn(async () => false),
  subscriptionFromPlanRow: vi.fn((plan: unknown, status: unknown) => ({
    plan: plan ?? "FREE",
    status: status ?? "NONE",
    startedAt: null,
    renewsAt: null,
    providerRef: null,
  })),
}));

import { getFlowState } from "./server";

const g = globalThis as unknown as { __REQ__?: { memo: Map<unknown, Map<unknown, unknown>> } };

/** A maximally-privileged row: if any of this ever leaks into an unauthenticated
 *  return value, the test must fail loudly. */
const ADMIN_ROW = {
  userId: "attacker",
  email: "attacker@evil.test",
  username: "attacker",
  name: "Attacker",
  image: null,
  role: "ADMIN",
  isAdmin: true,
  isVerified: true,
  onboardingCompletedAt: "2020-01-01T00:00:00Z",
  onboardingStep: "DONE",
  beautyProfile: {},
  contentPreferences: {},
  plan: "ELITE",
  planStatus: "ACTIVE",
  planRenewsAt: null,
  applicationStatus: "APPROVED",
  creatorProfileComplete: true,
};

const OK_USER = { id: "u1", email: "u1@x.test" };
const authOk = { data: { user: OK_USER }, error: null };
const authErr = { data: { user: null }, error: { message: "invalid JWT" } };

function rpcFor(name: string, data: unknown, error: unknown = null) {
  return vi.fn(async (fn: string) => {
    if (fn !== name) throw new Error(`unexpected rpc ${fn}`);
    return { data, error };
  });
}

beforeEach(() => {
  g.__REQ__ = { memo: new Map() };
  h.getUser.mockReset();
  h.refreshSession.mockReset();
  h.rpc.mockReset();
  h.cookiesGetAll.mockReset();
  h.cookiesGetAll.mockReturnValue([]);
  h.headersGet.mockReset();
  h.headersGet.mockReturnValue(null);
  h.readVerifiedMfaSession.mockReset();
  h.readVerifiedMfaSession.mockResolvedValue(true);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("speculative RPCs  -  a guest sends nothing", () => {
  it("no session cookie + failed verification -> UNAUTHENTICATED and ZERO rpc calls", async () => {
    h.getUser.mockResolvedValue(authErr);
    h.refreshSession.mockResolvedValue(authErr);
    h.rpc.mockImplementation(rpcFor("get_my_flow_state", [ADMIN_ROW]));

    const state = await getFlowState();

    expect(state.status).toBe("UNAUTHENTICATED");
    expect(h.rpc).not.toHaveBeenCalled(); // the gate that makes speculation free
  });

  it("no session cookie + successful verification (defensive path) still resolves the read", async () => {
    h.cookiesGetAll.mockReturnValue([]);
    h.getUser.mockResolvedValue(authOk);
    h.rpc.mockImplementation(async (fn: string) => {
      if (fn === "get_my_flow_state") return { data: [ADMIN_ROW], error: null };
      if (fn === "get_my_mfa_state") return { data: [{ totpEnabled: false, emailOtpEnabled: false }], error: null };
      throw new Error(`unexpected rpc ${fn}`);
    });

    const state = await getFlowState();
    expect(state.status).not.toBe("UNAUTHENTICATED");
    expect(state.userId).toBe("u1");
  });
});

describe("speculative RPCs  -  results are unreachable without verification", () => {
  it("session cookie present but token invalid, refresh fails -> UNAUTHENTICATED despite an ADMIN row arriving", async () => {
    h.cookiesGetAll.mockReturnValue([{ name: "sb-ref-auth-token.0", value: "x" }]);
    h.getUser.mockResolvedValue(authErr);
    h.refreshSession.mockResolvedValue(authErr);
    h.rpc.mockImplementation(async (fn: string) => {
      if (fn === "get_my_flow_state") return { data: [ADMIN_ROW], error: null };
      if (fn === "get_my_mfa_state") return { data: [{ totpEnabled: false, emailOtpEnabled: false }], error: null };
      throw new Error(`unexpected rpc ${fn}`);
    });

    const state = await getFlowState();

    // The RPCs DID run (that is the whole point) …
    expect(h.rpc).toHaveBeenCalled();
    // … and not one field of them reached the caller.
    expect(state.status).toBe("UNAUTHENTICATED");
    expect(state.userId).toBeNull();
    expect(state.role).not.toBe("ADMIN");
    expect(state.plan).not.toBe("ELITE");
    expect(JSON.stringify(state)).not.toContain("attacker");
  });

  it("session cookie present, token invalid, refresh SUCCEEDS -> the refreshed identity is used, not the RPC row", async () => {
    h.cookiesGetAll.mockReturnValue([{ name: "sb-ref-auth-token.0", value: "x" }]);
    h.getUser.mockResolvedValue(authErr);
    h.refreshSession.mockResolvedValue({ data: { user: { id: "u2", email: "u2@x.test" } }, error: null });
    h.rpc.mockImplementation(async (fn: string) => {
      if (fn === "get_my_flow_state") return { data: [{ ...ADMIN_ROW, userId: "u2", role: "USER" }], error: null };
      if (fn === "get_my_mfa_state") return { data: [{ totpEnabled: false, emailOtpEnabled: false }], error: null };
      throw new Error(`unexpected rpc ${fn}`);
    });

    const state = await getFlowState();
    expect(state.userId).toBe("u2");
    expect(state.status).not.toBe("UNAUTHENTICATED");
  });
});

describe("fails closed", () => {
  it("a throwing getUser is caught and degrades to UNAUTHENTICATED, never a crash", async () => {
    h.getUser.mockRejectedValue(new Error("socket hang up"));
    h.rpc.mockImplementation(rpcFor("get_my_flow_state", [ADMIN_ROW]));
    const state = await getFlowState();
    expect(state.status).toBe("UNAUTHENTICATED");
    expect(state.userId).toBeNull();
  });

  it("an unreadable profile row is treated as ONBOARDING_COMPLETE, not an admin session", async () => {
    h.cookiesGetAll.mockReturnValue([{ name: "sb-ref-auth-token.0", value: "x" }]);
    h.getUser.mockResolvedValue(authOk);
    h.rpc.mockImplementation(async (fn: string) => {
      if (fn === "get_my_flow_state") return { data: [], error: null };
      if (fn === "get_my_mfa_state") return { data: [], error: null };
      throw new Error(`unexpected rpc ${fn}`);
    });
    const state = await getFlowState();
    // Onboarding is no longer a blocking gate — username is collected at signup
    // time, so a missing profile row degrades to ONBOARDING_COMPLETE rather than
    // trapping the user in a flow that no longer exists.
    expect(state.status).toBe("ONBOARDING_COMPLETE");
    expect(state.userId).toBe("u1");
    expect(state.role).not.toBe("ADMIN");
  });

  it("an MFA-enabled account without the verified cookie routes to MFA_REQUIRED", async () => {
    h.cookiesGetAll.mockReturnValue([{ name: "sb-ref-auth-token.0", value: "x" }]);
    h.getUser.mockResolvedValue(authOk);
    h.rpc.mockImplementation(async (fn: string) => {
      if (fn === "get_my_flow_state") return { data: [ADMIN_ROW], error: null };
      if (fn === "get_my_mfa_state") return { data: [{ totpEnabled: true, emailOtpEnabled: false }], error: null };
      throw new Error(`unexpected rpc ${fn}`);
    });
    h.readVerifiedMfaSession.mockResolvedValue(false);
    const state = await getFlowState();
    expect(state.status).toBe("MFA_REQUIRED");
  });
});

describe("one verification per render", () => {
  it("calling getFlowState twice in one request reuses the cached render, so auth runs once", async () => {
    h.cookiesGetAll.mockReturnValue([{ name: "sb-ref-auth-token.0", value: "x" }]);
    h.getUser.mockResolvedValue(authOk);
    h.rpc.mockImplementation(async (fn: string) => {
      if (fn === "get_my_flow_state") return { data: [ADMIN_ROW], error: null };
      if (fn === "get_my_mfa_state") return { data: [{ totpEnabled: false, emailOtpEnabled: false }], error: null };
      throw new Error(`unexpected rpc ${fn}`);
    });

    const [a, b] = await Promise.all([getFlowState(), getFlowState()]);
    expect(a).toBe(b); // same cached render
    expect(h.getUser).toHaveBeenCalledTimes(1);
  });
});
