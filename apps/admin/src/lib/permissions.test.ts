import { afterEach, describe, expect, it } from "vitest";
import { moderationPermissionDenied, moderationReason } from "./permissions";

const actor = { id: "actor-1", role: "ADMIN", isAdmin: true };

afterEach(() => {
  delete process.env.ADMIN_SUPER_USER_IDS;
});

describe("moderationPermissionDenied", () => {
  it("forbids self-action", () => {
    expect(moderationPermissionDenied(actor, { id: "actor-1" })?.code).toBe("self_action_forbidden");
  });

  it("forbids targeting an admin when no super users are configured", () => {
    expect(moderationPermissionDenied(actor, { id: "other", role: "ADMIN", isAdmin: true })?.code).toBe(
      "admin_target_requires_super_user"
    );
  });

  it("allows a configured super user to target an admin", () => {
    process.env.ADMIN_SUPER_USER_IDS = "actor-1, someone-else";
    expect(moderationPermissionDenied(actor, { id: "other", role: "ADMIN", isAdmin: true })).toBeNull();
  });

  it("allows targeting a normal user", () => {
    expect(moderationPermissionDenied(actor, { id: "other", role: "CREATOR", isAdmin: false })).toBeNull();
  });
});

describe("moderationReason", () => {
  it("maps missing to null", () => {
    expect(moderationReason(undefined)).toEqual({ reason: null });
  });
  it("rejects non-strings and blank strings", () => {
    expect(moderationReason(42).invalid).toBe(true);
    expect(moderationReason("   ").invalid).toBe(true);
  });
  it("trims and bounds a reason", () => {
    expect(moderationReason("  spam  ")).toEqual({ reason: "spam" });
    expect(moderationReason("x".repeat(900)).reason).toHaveLength(500);
  });
});
