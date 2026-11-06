import { describe, expect, it, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({ rpc: h.rpc })) }));
vi.mock("@/lib/session", () => ({ getCurrentUser: vi.fn(async () => ({ id: "me" })) }));
vi.mock("server-only", () => ({}));

import { brandState, creatorPathState, getAccountPaths, canSeeBilling } from "./account-paths";

const app = (status: string) => ({ status, rejectionReason: null, createdAt: "2026-10-01" });

describe("brandState (spec §10  -  8 cases over 7 labels)", () => {
  it("USER, no application -> NOT_STARTED / 'Not started  -  Become a Brand →'", () => {
    expect(brandState("USER", null, false).state).toBe("NOT_STARTED");
    expect(brandState("USER", null, false).href).toBe("/brand/application");
  });
  it("USER, latest PENDING -> PENDING", () => {
    expect(brandState("USER", app("PENDING"), false).state).toBe("PENDING");
  });
  it("CREATOR, latest REJECTED -> NEEDS_CHANGES", () => {
    expect(brandState("CREATOR", app("REJECTED"), false).state).toBe("NEEDS_CHANGES");
  });
  it("BRAND, no application (legacy/admin-created), profile incomplete -> LEGACY_HOLDING", () => {
    const s = brandState("BRAND", null, false);
    expect(s.state).toBe("LEGACY_HOLDING");
    expect(s.label).toBe("Brand account active  -  complete your brand profile");
  });
  it("BRAND, no application, profile complete -> ACTIVE", () => {
    expect(brandState("BRAND", null, true).state).toBe("ACTIVE");
  });
  it("BRAND, APPROVED application, profile incomplete -> APPROVED_HOLDING", () => {
    const s = brandState("BRAND", app("APPROVED"), false);
    expect(s.state).toBe("APPROVED_HOLDING");
    expect(s.label).toBe("Approved  -  Complete your brand profile");
  });
  it("BRAND, APPROVED application, profile complete -> ACTIVE", () => {
    expect(brandState("BRAND", app("APPROVED"), true)).toMatchObject({ state: "ACTIVE", href: "/brand/manage" });
  });
  it("SUSPENDED -> SUSPENDED regardless", () => {
    expect(brandState("SUSPENDED", null, true).state).toBe("SUSPENDED");
    expect(brandState("SUSPENDED", app("APPROVED"), false).state).toBe("SUSPENDED");
  });
});

describe("creatorPathState", () => {
  it("capability -> ACTIVE -> /creator/workspace", () => {
    expect(creatorPathState({ role: "CREATOR", capability: true, latestApplication: null }))
      .toMatchObject({ state: "ACTIVE", href: "/creator/workspace" });
  });
  it("USER without application -> NOT_STARTED -> /settings/billing?intent=creator", () => {
    expect(creatorPathState({ role: "USER", capability: false, latestApplication: null }))
      .toMatchObject({ state: "NOT_STARTED", href: "/settings/billing?intent=creator" });
  });
  it("latest PENDING/REVIEW -> PENDING", () => {
    expect(creatorPathState({ role: "USER", capability: false, latestApplication: { status: "REVIEW" } }).state)
      .toBe("PENDING");
  });
  it("latest REJECTED -> NEEDS_CHANGES", () => {
    expect(creatorPathState({ role: "USER", capability: false, latestApplication: { status: "REJECTED" } }).state)
      .toBe("NEEDS_CHANGES");
  });
  it("SUSPENDED -> SUSPENDED with no href", () => {
    expect(creatorPathState({ role: "SUSPENDED", capability: false, latestApplication: null }))
      .toMatchObject({ state: "SUSPENDED", href: undefined });
  });
});

describe("getAccountPaths", () => {
  beforeEach(() => h.rpc.mockReset());

  it("throws when asked for another user's paths (RPC is auth-scoped)", async () => {
    const { getCurrentUser } = await import("@/lib/session");
    vi.mocked(getCurrentUser).mockResolvedValueOnce({ id: "me" } as any);
    await expect(getAccountPaths("someone-else")).rejects.toThrow(/self-only/);
  });

  it("merges intent, applications and profile completeness into one contract", async () => {
    const { getCurrentUser } = await import("@/lib/session");
    vi.mocked(getCurrentUser).mockResolvedValue({ id: "me" } as any);
    h.rpc.mockImplementation(async (fn: string) => {
      if (fn === "get_my_account_paths") return { data: {
        intent: "BRAND", role: "USER",
        brandApplication: { status: "PENDING", rejectionReason: null, createdAt: "2026-10-05" },
        creatorApplication: null,
      }, error: null };
      if (fn === "brand_profile_complete") return { data: false, error: null };
      return { data: null, error: null };
    });
    expect(await getAccountPaths("me")).toEqual({
      intent: "BRAND", role: "USER",
      brandApplication: { status: "PENDING", rejectionReason: null, createdAt: "2026-10-05" },
      creatorApplication: null, brandProfileComplete: false,
    });
  });
});

describe("canSeeBilling  -  who may open the purchasing surface", () => {
  it("lets an approved creator in, whatever their role", () => {
    expect(canSeeBilling({ role: "CREATOR", creatorCapability: true, brandApplication: null })).toBe(true);
    // A BRAND holding an approved CreatorApplication has the capability too.
    expect(canSeeBilling({ role: "BRAND", creatorCapability: true, brandApplication: null })).toBe(true);
  });

  it("lets any BRAND in  -  spec A10 treats those accounts as operating", () => {
    expect(canSeeBilling({ role: "BRAND", creatorCapability: false, brandApplication: null })).toBe(true);
    expect(canSeeBilling({ role: "BRAND", creatorCapability: false, brandApplication: app("PENDING") })).toBe(true);
  });

  it("lets in an approved brand application on any other role", () => {
    expect(canSeeBilling({ role: "USER", creatorCapability: false, brandApplication: app("APPROVED") })).toBe(true);
  });

  it("keeps out a plain account", () => {
    expect(canSeeBilling({ role: "USER", creatorCapability: false, brandApplication: null })).toBe(false);
  });

  it("keeps out pending and rejected brand applications  -  approval is the gate", () => {
    for (const status of ["PENDING", "REVIEW", "REJECTED", "NEEDS_CHANGES"]) {
      expect(canSeeBilling({ role: "USER", creatorCapability: false, brandApplication: app(status) })).toBe(false);
    }
  });
});
