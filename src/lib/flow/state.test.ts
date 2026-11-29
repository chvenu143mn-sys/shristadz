import { describe, it, expect } from "vitest";
import { isSafeRedirectPath } from "../redirect";
import {
  INITIAL_FLOW_STATE,
  isPublicPath,
  loginPathFor,
  postAuthDestination,
  resolveCreatorJourneyStatus,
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

  it("lets guests open a deal details page", () => {
    expect(isPublicPath("/deals/deal-1")).toBe(true);
    expect(resolveDestination(guest, "/deals/deal-1")).toBeNull();
  });

  it("lets guests reach the public pricing page", () => {
    expect(isPublicPath("/pricing")).toBe(true);
    expect(resolveDestination(guest, "/pricing")).toBeNull();
  });

  it("lets guests open a hashtag page (it is a sitemap + canonical/OG surface)", () => {
    expect(isPublicPath("/h/music")).toBe(true);
    expect(resolveDestination(guest, "/h/music")).toBeNull();
    expect(isPublicPath("/h/some%20tag")).toBe(true);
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

describe("resolveCreatorJourneyStatus — the creator ladder", () => {
  const base = {
    hasCapability: true,
    subscriptionEntitled: false,
    creatorSetupComplete: false,
    isAdminAccount: false,
  };

  it("keeps a consumer (no capability) on ONBOARDING_COMPLETE regardless of subscription", () => {
    expect(
      resolveCreatorJourneyStatus({ ...base, hasCapability: false, subscriptionEntitled: true }),
    ).toBe("ONBOARDING_COMPLETE");
  });

  it("an approved application alone does NOT bypass the subscription requirement", () => {
    // hasCapability=true (approved) but no paid ACTIVE subscription.
    expect(resolveCreatorJourneyStatus(base)).toBe("CREATOR_SUBSCRIPTION_REQUIRED");
  });

  it("requires setup after the subscription is active", () => {
    expect(
      resolveCreatorJourneyStatus({ ...base, subscriptionEntitled: true }),
    ).toBe("CREATOR_SETUP_REQUIRED");
  });

  it("resolves CREATOR_ACTIVE only when entitled AND set up", () => {
    expect(
      resolveCreatorJourneyStatus({ ...base, subscriptionEntitled: true, creatorSetupComplete: true }),
    ).toBe("CREATOR_ACTIVE");
  });

  it("an admin with capability but no subscription stays a consumer (no funnel)", () => {
    expect(
      resolveCreatorJourneyStatus({ ...base, isAdminAccount: true }),
    ).toBe("ONBOARDING_COMPLETE");
  });

  it("an entitled, set-up admin still resolves to CREATOR_ACTIVE", () => {
    expect(
      resolveCreatorJourneyStatus({
        ...base,
        subscriptionEntitled: true,
        creatorSetupComplete: true,
        isAdminAccount: true,
      }),
    ).toBe("CREATOR_ACTIVE");
  });
});

describe("resolveDestination — creator status routing", () => {
  const status = (s: FlowState["status"]): FlowState => ({ ...authed, status: s });

  it("routes a subscription-required creator to billing with intent", () => {
    expect(resolveDestination(status("CREATOR_SUBSCRIPTION_REQUIRED"), "/creator/workspace")).toBe(
      "/settings/billing?intent=creator",
    );
    expect(resolveDestination(status("CREATOR_SUBSCRIPTION_REQUIRED"), "/")).toBe(
      "/settings/billing?intent=creator",
    );
    // The billing page itself is allowed to stay.
    expect(resolveDestination(status("CREATOR_SUBSCRIPTION_REQUIRED"), "/settings/billing")).toBeNull();
  });

  it("routes a setup-required creator to /creator/setup", () => {
    expect(resolveDestination(status("CREATOR_SETUP_REQUIRED"), "/creator/workspace")).toBe(
      "/creator/setup",
    );
    expect(resolveDestination(status("CREATOR_SETUP_REQUIRED"), "/")).toBe("/creator/setup");
    expect(resolveDestination(status("CREATOR_SETUP_REQUIRED"), "/creator/setup")).toBeNull();
  });

  it("routes an active creator away from application/setup into the workspace", () => {
    expect(resolveDestination(status("CREATOR_ACTIVE"), "/become-creator")).toBe(
      "/creator/workspace",
    );
    expect(resolveDestination(status("CREATOR_ACTIVE"), "/creator/setup")).toBe(
      "/creator/workspace",
    );
  });

  it("never cages a required creator away from settings, feed or logout", () => {
    expect(resolveDestination(status("CREATOR_SUBSCRIPTION_REQUIRED"), "/settings")).toBeNull();
    expect(resolveDestination(status("CREATOR_SUBSCRIPTION_REQUIRED"), "/feed")).toBeNull();
    expect(resolveDestination(status("CREATOR_SETUP_REQUIRED"), "/settings")).toBeNull();
    expect(resolveDestination(status("CREATOR_SETUP_REQUIRED"), "/logout")).toBeNull();
  });
});
