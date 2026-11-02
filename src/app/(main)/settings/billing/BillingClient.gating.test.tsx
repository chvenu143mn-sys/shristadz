import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { replaceMock, refreshMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  refreshMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, refresh: refreshMock, push: vi.fn() }),
}));

vi.mock("@/hooks/useBack", () => ({ useBack: () => vi.fn() }));
vi.mock("@/lib/ui/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/razorpay-checkout", () => ({
  loadCheckoutJs: vi.fn(),
  RazorpayWindow: {},
}));

import BillingClient from "./BillingClient";
import type { BillingCycle } from "@/lib/pricing-types";
import type { PlanOffer } from "@/lib/plan-presentation";
import { toPlanOffer } from "@/lib/plan-presentation";
import { PlanEntitlements } from "@/lib/entitlements/types";

/**
 * Plan & billing used to sell to every signed-in account: with `intent === null`
 * the `intent !== "creator" || isCreator` guard was trivially true, so a plain
 * USER with no application on file met Buy buttons for a plan approval would
 * then refuse. `canSeeBilling()` now decides, and this file is where that
 * decision is proven  -  both halves, and the order the funnel runs in.
 */

function makePlans(): PlanOffer[] {
  return (["PRO", "GOLD"] as const).map((id) =>
    toPlanOffer({
      id,
      entitlements: PlanEntitlements[id],
      pricePaise: id === "PRO" ? 39900 : 79900,
      wasPricePaise: null,
      annualPricePaise: id === "PRO" ? 399000 : 799000,
      annualWasPricePaise: null,
    })
  );
}

const application = {
  creator: { state: "NOT_STARTED" as const, label: "Not started" },
  brand: { state: "NOT_STARTED" as const, label: "Not started" },
};

function renderBilling(overrides: Partial<React.ComponentProps<typeof BillingClient>> = {}) {
  const props = {
    subscription: {
      plan: "FREE" as const,
      status: "NONE" as const,
      startedAt: null,
      renewsAt: null,
      providerRef: null,
    },
    entitlements: {
      videoLimit: 4,
      analytics: false,
      maxResolution: "720p" as const,
      priorityModeration: false,
      verifiedBadge: false,
    },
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
      ctaLabel: "Buy plan",
      targetPlan: "GOLD" as const,
      ctaReassurance: "Cancel anytime",
      defaultCycle: "monthly" as BillingCycle,
      annualNote: "",
    },
    intent: null,
    isCreator: false,
    approved: false,
    application,
    pendingCheckout: null,
    dunning: null,
    ...overrides,
  };
  return render(<BillingClient {...(props as React.ComponentProps<typeof BillingClient>)} />);
}

const comesBefore = (a: Element, b: Element) =>
  (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

describe("unapproved visitors cannot buy", () => {
  it("renders no checkout affordance for a plain account", () => {
    renderBilling();
    // One Buy button per card, so count rather than pick one.
    expect(screen.queryAllByRole("button", { name: /buy plan/i })).toHaveLength(0);
    expect(screen.queryAllByRole("button", { name: /switch to/i })).toHaveLength(0);
  });

  it("states both application paths rather than leaving the visitor stuck", () => {
    renderBilling();
    expect(screen.getByRole("link", { name: /apply as a creator/i })).toHaveAttribute(
      "href",
      "/settings/billing?intent=creator"
    );
    expect(screen.getByRole("link", { name: /apply as a brand/i })).toHaveAttribute(
      "href",
      "/brand/application"
    );
  });

  it("shows each paid plan under its own heading, read-only", () => {
    renderBilling();
    const paidHeadings = screen.getAllByRole("heading", { level: 3 });
    expect(paidHeadings.length).toBeGreaterThanOrEqual(2);
    // Prices stay visible as reference material  -  the point is that nothing
    // under them can be acted on.
    expect(screen.getByText(/₹399/)).toBeInTheDocument();
    expect(screen.getByText(/₹799/)).toBeInTheDocument();
    expect(screen.queryAllByRole("button", { name: /buy plan/i })).toHaveLength(0);
  });

  it("runs checklist, then application, then plan detail  -  in that order", () => {
    const { container } = renderBilling({ intent: "creator" });
    const checklist = screen.getByText("Getting started").closest("section")!;
    const form = screen.getByRole("heading", { name: "Become a creator" }).closest("section")!;
    const plans = screen.getByRole("heading", { name: "Plans", level: 2 }).closest("section")!;

    expect(comesBefore(checklist, form)).toBe(true);
    expect(comesBefore(form, plans)).toBe(true);
    expect(container).toBeTruthy();
  });

  it("keeps the plan-detail footnote honest about when payment opens", () => {
    renderBilling();
    expect(screen.getByText(/never charged before then/i)).toBeInTheDocument();
  });
});

describe("approved brands and creators still get the full surface", () => {
  it("offers checkout and hides the application checklist", () => {
    renderBilling({ approved: true, isCreator: true });
    expect(screen.getAllByRole("button", { name: /buy plan/i }).length).toBeGreaterThan(0);
    expect(screen.queryByText("Getting started")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Plans", level: 2 })).toBeNull();
  });

  it("an approved brand (no creator capability) is let in too", () => {
    renderBilling({ approved: true, isCreator: false });
    expect(screen.getAllByRole("button", { name: /buy plan/i }).length).toBeGreaterThan(0);
    expect(screen.queryByText("Getting started")).toBeNull();
  });

  it("an approved creator on the creator funnel still sees plans (the old guard's bug)", () => {
    renderBilling({ approved: true, isCreator: true, intent: "creator" });
    expect(screen.getAllByRole("button", { name: /buy plan/i }).length).toBeGreaterThan(0);
    expect(screen.queryByText("Getting started")).toBeNull();
  });
});
