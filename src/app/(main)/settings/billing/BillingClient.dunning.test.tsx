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

function renderBilling(overrides: Partial<React.ComponentProps<typeof BillingClient>> = {}) {
  const props = {
    subscription: {
      plan: "GOLD" as const,
      status: "PAST_DUE" as const,
      startedAt: "2026-08-01T00:00:00.000Z",
      renewsAt: null,
      providerRef: "sub_L5xQRjmOL2UZdK",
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
      ctaLabel: "Continue",
      targetPlan: "GOLD" as const,
      ctaReassurance: "Cancel anytime",
      defaultCycle: "monthly" as BillingCycle,
      annualNote: "",
    },
    intent: null,
    isCreator: true,
    approved: true,
    application: {
      creator: { state: "ACTIVE" as const, label: "Active" },
      brand: { state: "NOT_STARTED" as const, label: "Not started" },
    },
    pendingCheckout: null,
    dunning: {
      retryUrl: "https://razorpay.com/update",
      supportEmail: "support@getnayi.com",
    },
    ...overrides,
  };
  return render(<BillingClient {...(props as React.ComponentProps<typeof BillingClient>)} />);
}

describe("BillingClient in-flight checkout notice (F1)", () => {
  // /api/billing/checkout answers 409 CHECKOUT_IN_PROGRESS whenever a pending
  // row is live. Nothing on this page explained that, so the customer saw the
  // error only after clicking Buy  -  with no idea a checkout was already open.
  it("tells a customer with a live pending checkout that one is already running", () => {
    renderBilling({
      pendingCheckout: { planId: "GOLD", since: "2026-10-14T09:00:00.000Z" },
      subscription: {
        plan: "FREE",
        status: "NONE",
        startedAt: null,
        renewsAt: null,
        providerRef: null,
      },
    } as Partial<React.ComponentProps<typeof BillingClient>>);
    expect(screen.getByText(/already have a checkout/i)).toBeInTheDocument();
    // A customer mid-checkout has not failed a payment, so the dunning
    // recovery block must not also appear.
    expect(screen.queryByRole("link", { name: /retry payment/i })).toBeNull();
    expect(screen.queryByText(/couldn't take your payment/i)).toBeNull();
  });

  it("shows no pending notice when there is no live checkout", () => {
    renderBilling();
    expect(screen.queryByText(/already have a checkout/i)).toBeNull();
  });
});

describe("BillingClient dunning recovery (F1)", () => {
  it("offers a retry link to a subscriber whose renewal failed", () => {
    renderBilling();
    const link = screen.getByRole("link", { name: /retry payment/i });
    expect(link).toHaveAttribute("href", "https://razorpay.com/update");
  });

  it("shows the support address as the fallback escape hatch", () => {
    renderBilling();
    expect(screen.getByText(/support@getnayi\.com/)).toBeInTheDocument();
  });

  it("renders no retry link for an ACTIVE subscriber", () => {
    renderBilling({
      subscription: {
        plan: "GOLD",
        status: "ACTIVE",
        startedAt: "2026-08-01T00:00:00.000Z",
        renewsAt: "2026-11-01T00:00:00.000Z",
        providerRef: "sub_L5xQRjmOL2UZdK",
      },
      dunning: null,
    } as Partial<React.ComponentProps<typeof BillingClient>>);
    expect(screen.queryByRole("link", { name: /retry payment/i })).toBeNull();
  });

  it("degrades to a mailto when no Razorpay update link is configured", () => {
    renderBilling({ dunning: { retryUrl: null, supportEmail: "support@getnayi.com" } } as Partial<
      React.ComponentProps<typeof BillingClient>
    >);
    const cta = screen
      .getAllByRole("link")
      .find((el) => el.className.includes("st-btn"));
    expect(cta).toBeDefined();
    expect(cta).toHaveAttribute("href", "mailto:support@getnayi.com");
    expect(cta).not.toHaveAttribute("target");
  });
});