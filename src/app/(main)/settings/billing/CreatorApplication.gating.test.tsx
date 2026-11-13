/**
 * Gating contract for the creator application surface (docs/tasks/TASK-131),
 * covering the decisions in docs/superpowers/plans/2026-10-16-creator-funnel-repair.md:
 *
 *  - the form mounts only on `?intent=creator` and only while `!isCreator`
 *  - exactly one plan list renders: PlanGrid, EliteStrip and ComparisonTable
 *    are all suppressed under the creator intent                            (D2)
 *  - a plan the visitor already holds is never resold, but FREE always stays
 *    because it is the Apply button                                          (D4)
 *  - a Silver/Gold tap stays on the funnel: it opens the application for an
 *    unapproved visitor (BUG-001), and runs checkout in place for one the gate
 *    admits - never `router.push`-ing off `?intent=creator`                  (D5)
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { pushSpy, refreshSpy, fetchSpy } = vi.hoisted(() => ({
  pushSpy: vi.fn(),
  refreshSpy: vi.fn(),
  fetchSpy: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushSpy,
    replace: vi.fn(),
    back: vi.fn(),
    refresh: refreshSpy,
    prefetch: vi.fn(),
    pathname: "/settings/billing",
  }),
  useSearchParams: () => new URLSearchParams("intent=creator"),
  usePathname: () => "/settings/billing",
}));

vi.mock("@/hooks/useBack", () => ({ useBack: () => vi.fn() }));
vi.mock("@/lib/ui/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/razorpay-checkout", () => ({
  loadCheckoutJs: vi.fn(),
  RazorpayWindow: {},
}));

import BillingClient from "./BillingClient";
import type { PlanOffer } from "@/lib/plan-presentation";
import { toPlanOffer } from "@/lib/plan-presentation";
import { PlanEntitlements } from "@/lib/entitlements/types";

function makePlans(): PlanOffer[] {
  // FREE is included on purpose: D4 requires it to survive the owned-plan
  // filter, so it has to be in the offer list to begin with.
  return (["FREE", "PRO", "GOLD"] as const).map((id) =>
    toPlanOffer({
      id,
      entitlements: PlanEntitlements[id],
      pricePaise: id === "FREE" ? 0 : id === "PRO" ? 39900 : 79900,
      wasPricePaise: null,
      annualPricePaise: id === "FREE" ? 0 : id === "PRO" ? 399000 : 799000,
      annualWasPricePaise: null,
    })
  );
}

type Overrides = Partial<React.ComponentProps<typeof BillingClient>>;

function renderBilling(overrides: Overrides = {}) {
  const props = {
    subscription: {
      plan: "FREE" as const,
      status: "NONE" as const,
      startedAt: null,
      renewsAt: null,
      providerRef: null,
    },
    entitlements: PlanEntitlements.FREE,
    quota: { used: 0, limit: 4, remaining: 4 },
    plans: makePlans(),
    purchasable: {
      FREE: { monthly: false, annual: false },
      PRO: { monthly: true, annual: true },
      GOLD: { monthly: true, annual: true },
      ELITE: { monthly: false, annual: false },
    },
    introHints: { FREE: null, PRO: null, GOLD: null, ELITE: null },
    prefill: { name: "Test", email: "t@example.com" },
    config: {
      eyebrow: "Go further",
      headline: "Pick a plan",
      subhead: "Raise your limits",
      ctaLabel: "Continue",
      targetPlan: "GOLD" as const,
      ctaReassurance: "Cancel anytime",
      defaultCycle: "monthly" as const,
      annualNote: "",
    },
    intent: "creator" as const,
    isCreator: false,
    // An applicant who has not been approved yet  -  the default for this suite,
    // which is all about the creator funnel. Tests that stand in for an already
    // approved account pass `approved: true` alongside `isCreator: true`.
    approved: false,
    application: {
      creator: { state: "NOT_STARTED" as const, label: "Not started" },
      brand: { state: "NOT_STARTED" as const, label: "Not started" },
    },
    pendingCheckout: null,
    ...overrides,
  };
  return render(<BillingClient {...(props as React.ComponentProps<typeof BillingClient>)} />);
}

beforeEach(() => {
  pushSpy.mockReset();
  refreshSpy.mockReset();
  fetchSpy.mockReset();
  fetchSpy.mockImplementation(async (input: RequestInfo | URL) => {
    const url = String(input);
    const body =
      url === "/api/creator/application"
        ? { status: "NONE" }
        : url === "/api/billing/checkout"
          ? { ok: false, error: "test" }
          : [];
    return { ok: url !== "/api/billing/checkout", status: 200, json: async () => body } as Response;
  });
  globalThis.fetch = fetchSpy as unknown as typeof fetch;
});

describe("creator application gating", () => {
  it("mounts the creator application on the creator intent", async () => {
    renderBilling();
    expect(await screen.findByTestId("become-creator")).toBeInTheDocument();
  });

  it("does not mount for an approved creator", async () => {
    renderBilling({ isCreator: true, approved: true });
    await waitFor(() =>
      expect(document.querySelector(".st-priceGrid")).not.toBeNull()
    );
    expect(screen.queryByTestId("become-creator")).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalledWith("/api/creator/application");
  });

  it("does not mount without the creator intent", async () => {
    renderBilling({ intent: null, approved: true });
    await waitFor(() =>
      expect(document.querySelector(".st-priceGrid")).not.toBeNull()
    );
    expect(screen.queryByTestId("become-creator")).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalledWith("/api/creator/application");
  });

  it("renders the creator surface exactly once", async () => {
    renderBilling();
    await screen.findByTestId("become-creator");
    expect(
      document.querySelectorAll('[data-testid="become-creator"]')
    ).toHaveLength(1);
  });

  // D2  -  suppressing PlanGrid alone left ComparisonTable reprinting the same
  // three plans directly above the creator cards.
  it("renders exactly one plan list under the creator intent", async () => {
    renderBilling();
    await screen.findByTestId("become-creator");
    expect(document.querySelector(".st-priceGrid")).toBeNull();
    expect(document.querySelector(".st-cmp")).toBeNull();
    expect(document.querySelector(".st-priceCurrent")).toBeNull();
  });

  it("keeps the general pricing surfaces for an approved account without the intent", async () => {
    renderBilling({ intent: null, approved: true });
    await waitFor(() => {
      expect(document.querySelector(".st-priceGrid")).not.toBeNull();
      expect(document.querySelector(".st-cmp")).not.toBeNull();
    });
  });

  // The other half of that rule, now that canSeeBilling() decides: an
  // unapproved account arriving without the intent gets the funnel instead of
  // a storefront. BillingClient.gating.test.tsx covers it in depth; asserted
  // here too so the two suites can never drift into disagreeing about what
  // "everyone else" is allowed to see.
  it("gives an unapproved account without the intent the funnel, not a storefront", async () => {
    renderBilling({ intent: null, approved: false });
    expect(await screen.findByText("Getting started")).toBeInTheDocument();
    expect(document.querySelector(".st-priceGrid")).toBeNull();
    // "Continue" is this suite's ctaLabel, so none can appear while checkout
    // is locked  -  the unapproved visitor only gets application links.
    expect(screen.queryAllByRole("button", { name: /continue/i })).toHaveLength(0);
  });

  // D4  -  the owned card drops, but FREE stays: it is the button that opens
  // the application form, and the e2e selects it by this exact text.
  it("keeps FREE and filters a plan the visitor already holds", async () => {
    renderBilling({
      subscription: {
        plan: "PRO",
        status: "ACTIVE",
        startedAt: "2026-08-01T00:00:00.000Z",
        renewsAt: null,
        providerRef: null,
      },
      entitlements: PlanEntitlements.PRO,
    });
    const surface = await screen.findByTestId("become-creator");
    // Scope to the cards: the header prints "Current: <plan>" and the FAQ
    // below repeats plan names, so the whole surface is not a clean probe.
    const cards = surface.querySelector(".sub-applyList") as HTMLElement;
    await waitFor(() => expect(cards).toHaveTextContent("4 videos per month"));
    expect(cards).not.toHaveTextContent("Creator Silver");
    expect(cards).toHaveTextContent("Creator Gold");
  });

  // BUG-001 (2026-11-01 billing QA). D5 only bought "don't navigate away"; it
  // never asked whether the visitor was allowed to pay at all, so an unapproved
  // account tapping Silver/Gold went straight to a real Razorpay checkout  -  on
  // a page that promises "you are never charged before then". The paid card now
  // opens the application in place: still no router.push (D5's actual concern),
  // but no transaction either.
  it("opens the application in place instead of transacting on a paid card", async () => {
    renderBilling();
    const surface = await screen.findByTestId("become-creator");
    const gold = surface.querySelector('[data-plan="GOLD"]') as HTMLElement | null;
    expect(gold).not.toBeNull();

    gold!.click();

    await waitFor(() => expect(screen.getByPlaceholderText("Display name")).toBeInTheDocument());
    expect(fetchSpy).not.toHaveBeenCalledWith("/api/billing/checkout", expect.anything());
    expect(pushSpy).not.toHaveBeenCalled();
  });

  // The other half of the same rule: an account that IS admitted (an approved
  // brand on the creator funnel, say) must keep the tap-to-checkout behaviour,
  // or the fix would have quietly closed purchasing for everyone.
  it("still transacts in place on a paid card for an admitted account", async () => {
    renderBilling({ approved: true, isCreator: false });
    const surface = await screen.findByTestId("become-creator");
    const gold = surface.querySelector('[data-plan="GOLD"]') as HTMLElement | null;
    expect(gold).not.toBeNull();

    gold!.click();

    await waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledWith("/api/billing/checkout", expect.anything())
    );
    expect(pushSpy).not.toHaveBeenCalled();
  });

  // Consequence of D2: the grid must come back for an approved creator, who
  // gets no creator block, or they would land on a page with no plans at all.
  it("restores the pricing surfaces for an approved creator on the same URL", async () => {
    renderBilling({ intent: "creator", isCreator: true, approved: true });
    await waitFor(() => {
      expect(document.querySelector(".st-priceGrid")).not.toBeNull();
      expect(document.querySelector(".st-cmp")).not.toBeNull();
    });
    expect(screen.queryByTestId("become-creator")).not.toBeInTheDocument();
  });
});

describe("creator application guardian consent", () => {
  it("shows the guardian checkbox to a minor and sends guardianConsent on submit", async () => {
    renderBilling({ isMinor: true });

    // Open the application form from the plan phase.
    await waitFor(() => {
      expect(screen.getByTestId("become-creator")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("become-creator").querySelector('[data-plan="FREE"]') as HTMLElement);

    const checkbox = await screen.findByRole("checkbox");
    expect(screen.getByText(/parent or guardian/i)).toBeInTheDocument();

    fireEvent.click(checkbox);
    fireEvent.change(screen.getByPlaceholderText("Display name"), { target: { value: "Test Creator" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit application" }));

    await waitFor(() => {
      const post = fetchSpy.mock.calls.find(
        ([url, init]) => String(url) === "/api/creator/application" && init?.method === "POST"
      );
      expect(post).toBeDefined();
      const body = JSON.parse(String(post?.[1]?.body));
      expect(body.guardianConsent).toBe(true);
    });
  });

  it("never renders the guardian checkbox for an adult even on the creator form", async () => {
    renderBilling();
    await waitFor(() => {
      expect(screen.getByTestId("become-creator")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("become-creator").querySelector('[data-plan="FREE"]') as HTMLElement);
    await screen.findByPlaceholderText("Display name");
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
