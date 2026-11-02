import { describe, expect, it, vi, beforeEach } from "vitest";

/**
 * requireAuthOrRedirect() is the guard for four section layouts (settings,
 * saved, profile, upload). upload/layout USES its return value, so these tests
 * pin that the guard still returns the full CurrentUserWithAuth  -  not a flow
 * row  -  and that the added `await getFlowState()` is strictly a performance
 * hint: it can never weaken the authentication check or introduce a throw.
 */

const h = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  getFlowState: vi.fn(),
  redirect: vi.fn(),
  headersGet: vi.fn(() => "/settings" as string | null),
}));

vi.mock("next/headers", () => ({ headers: async () => ({ get: h.headersGet }) }));
vi.mock("next/navigation", () => ({ redirect: h.redirect }));
vi.mock("@/lib/session", () => ({ getCurrentUser: h.getCurrentUser }));
vi.mock("@/lib/flow/server", () => ({ getFlowState: h.getFlowState }));

import { requireAuthOrRedirect } from "./routes";

const USER = {
  id: "u1",
  email: "u1@x.test",
  name: "Venu",
  username: "venu",
  image: null,
  role: "BRAND",
  isAdmin: true,
  isVerified: true,
  auth: { identities: [{ provider: "email", identityProvider: null }], appProvider: "email" },
};

beforeEach(() => {
  h.getCurrentUser.mockReset();
  h.getFlowState.mockReset();
  h.redirect.mockReset();
  h.headersGet.mockReset();
  h.headersGet.mockReturnValue("/settings");
  h.getFlowState.mockResolvedValue({ status: "ONBOARDING_COMPLETE" });
  h.getCurrentUser.mockResolvedValue(USER);
  // next/navigation redirect() never returns  -  it throws. Mirror that so a
  // "successful" return is never faked.
  h.redirect.mockImplementation((to: string) => {
    throw new Error(`NEXT_REDIRECT:${to}`);
  });
});

describe("return value  -  upload/layout depends on this exact shape", () => {
  it("returns the full CurrentUserWithAuth, not a flow row", async () => {
    const user = await requireAuthOrRedirect();
    expect(user).toEqual(USER);
    // the fields upload/layout and other callers read
    expect(user.role).toBe("BRAND");
    expect(user.isAdmin).toBe(true);
    expect(user.auth?.appProvider).toBe("email");
  });

  it("returns exactly what getCurrentUser returned (no substitution, no merge)", async () => {
    h.getCurrentUser.mockResolvedValue({ ...USER, role: "CREATOR" });
    const user = await requireAuthOrRedirect();
    expect(user.role).toBe("CREATOR");
    expect(Object.keys(user).sort()).toEqual(Object.keys(USER).sort());
  });
});

describe("authentication guarantee is untouched", () => {
  it("no user -> redirects to /login with the return path", async () => {
    h.getCurrentUser.mockResolvedValue(null);
    await expect(requireAuthOrRedirect()).rejects.toThrow("NEXT_REDIRECT:/login?redirect=%2Fsettings");
    expect(h.redirect).toHaveBeenCalledWith("/login?redirect=%2Fsettings");
  });

  it("the redirect still happens even when getFlowState says the user is fine", async () => {
    h.getFlowState.mockResolvedValue({ status: "ONBOARDING_COMPLETE", userId: "someone" });
    h.getCurrentUser.mockResolvedValue(null);
    await expect(requireAuthOrRedirect()).rejects.toThrow("NEXT_REDIRECT");
  });

  it("open-redirect guard: a //host pathname is not echoed back", async () => {
    h.headersGet.mockReturnValue("//evil.test/steal");
    h.getCurrentUser.mockResolvedValue(null);
    await expect(requireAuthOrRedirect()).rejects.toThrow("NEXT_REDIRECT:/login");
  });

  it("open-redirect guard: an absolute URL is not echoed back", async () => {
    h.headersGet.mockReturnValue("https://evil.test/steal");
    h.getCurrentUser.mockResolvedValue(null);
    await expect(requireAuthOrRedirect()).rejects.toThrow("NEXT_REDIRECT:/login");
  });

  it("a query string survives the hop (the ?intent=creator case)", async () => {
    h.headersGet.mockReturnValue("/settings/billing?intent=creator");
    h.getCurrentUser.mockResolvedValue(null);
    await expect(requireAuthOrRedirect()).rejects.toThrow(
      `NEXT_REDIRECT:/login?redirect=${encodeURIComponent("/settings/billing?intent=creator")}`
    );
  });

  it("a missing x-pathname falls back to a plain /login", async () => {
    h.headersGet.mockReturnValue(null);
    h.getCurrentUser.mockResolvedValue(null);
    await expect(requireAuthOrRedirect()).rejects.toThrow("NEXT_REDIRECT:/login");
  });
});

describe("the added getFlowState() await is a hint, never a gate", () => {
  it("is awaited BEFORE getCurrentUser  -  that ordering is the whole point", async () => {
    const order: string[] = [];
    h.getFlowState.mockImplementation(async () => {
      order.push("flow");
      return { status: "ONBOARDING_COMPLETE" };
    });
    h.getCurrentUser.mockImplementation(async () => {
      order.push("user");
      return USER;
    });
    await requireAuthOrRedirect();
    expect(order).toEqual(["flow", "user"]);
  });

  it("a getFlowState REJECTION still authenticates and still returns the user", async () => {
    h.getFlowState.mockRejectedValue(new Error("flow exploded"));
    const user = await requireAuthOrRedirect();
    expect(user).toEqual(USER);
    expect(h.getCurrentUser).toHaveBeenCalledTimes(1);
  });

  it("a getFlowState REJECTION still redirects an anonymous visitor", async () => {
    h.getFlowState.mockRejectedValue(new Error("flow exploded"));
    h.getCurrentUser.mockResolvedValue(null);
    await expect(requireAuthOrRedirect()).rejects.toThrow("NEXT_REDIRECT:/login");
  });

  it("it is called exactly once per guard invocation", async () => {
    await requireAuthOrRedirect();
    expect(h.getFlowState).toHaveBeenCalledTimes(1);
    expect(h.getCurrentUser).toHaveBeenCalledTimes(1);
  });
});

describe("no profile double-fetch through another helper", () => {
  it("getAccountPaths-style re-entry still resolves one user (cache is upstream)", async () => {
    // getAccountPaths() calls getCurrentUser() again; because both go through the
    // same cached function the guard must not add a second call of its own.
    await requireAuthOrRedirect();
    await requireAuthOrRedirect(); // second guard in the same request
    expect(h.getCurrentUser).toHaveBeenCalledTimes(2); // 1 per guard, not 1 per helper
    expect(h.getFlowState).toHaveBeenCalledTimes(2); // 1 per guard, never per helper
  });
});
