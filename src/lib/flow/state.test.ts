import { describe, it, expect } from "vitest";
import { isSafeRedirectPath } from "../redirect";
import {
  INITIAL_FLOW_STATE,
  isPublicPath,
  loginPathFor,
  postAuthDestination,
  resolveDestination,
  type FlowState,
} from "./state";

const guest: FlowState = { ...INITIAL_FLOW_STATE, status: "UNAUTHENTICATED" };
const authed: FlowState = {
  ...INITIAL_FLOW_STATE,
  status: "ONBOARDING_COMPLETE",
  userId: "u_1",
};

describe("guest allowlist", () => {
  it("lets a signed-out visitor reach the legacy creator entry point", () => {
    expect(isPublicPath("/become-creator")).toBe(true);
  });

  it("still requires a session for the billing page it forwards to", () => {
    expect(isPublicPath("/settings/billing")).toBe(false);
  });

  it("lets guests browse the deals discovery surface", () => {
    expect(isPublicPath("/deals")).toBe(true);
    expect(resolveDestination(guest, "/deals")).toBeNull();
  });

  it("lets guests reach the public pricing page", () => {
    expect(isPublicPath("/pricing")).toBe(true);
    expect(resolveDestination(guest, "/pricing")).toBeNull();
  });
});

describe("?intent=creator survives the login hop", () => {
  it("keeps the query in the redirect the resolver emits", () => {
    const destination = resolveDestination(guest, "/settings/billing?intent=creator");
    expect(destination).toBe(
      `/login?redirect=${encodeURIComponent("/settings/billing?intent=creator")}`,
    );
  });

  it("keeps the query in loginPathFor", () => {
    expect(loginPathFor("/settings/billing?intent=creator")).toBe(
      `/login?redirect=${encodeURIComponent("/settings/billing?intent=creator")}`,
    );
  });

  it("keeps the query when deciding the post-auth destination", () => {
    expect(postAuthDestination(authed, "/settings/billing?intent=creator")).toBe(
      "/settings/billing?intent=creator",
    );
  });

  it("still returns /login with no redirect for a public path", () => {
    expect(loginPathFor("/become-creator?intent=creator")).toBe("/login");
  });

  it("drops every query key that is not on the allowlist", () => {
    const hostile = "/settings/billing?intent=creator&next=https%3A%2F%2Fevil.example";
    expect(postAuthDestination(authed, hostile)).toBe("/settings/billing?intent=creator");
  });

  it("never lets a non allowlisted query survive on a resolver decision", () => {
    const hostile = "/settings/billing?next=https%3A%2F%2Fevil.example";
    expect(postAuthDestination(authed, hostile)).toBe("/settings/billing");
  });

  it("refuses to carry a query onto a protocol relative target", () => {
    expect(postAuthDestination(authed, "//evil.example?intent=creator")).not.toContain(
      "evil.example",
    );
  });

  it("emits a redirect value that passes the open-redirect guard", () => {
    const destination = resolveDestination(guest, "/settings/billing?intent=creator");
    expect(destination).not.toBeNull();
    const value = decodeURIComponent(destination!.split("redirect=")[1]);
    expect(isSafeRedirectPath(value)).toBe(true);
    expect(postAuthDestination(authed, value)).toBe("/settings/billing?intent=creator");
  });
});
