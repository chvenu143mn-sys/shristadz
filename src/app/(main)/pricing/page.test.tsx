/**
 * BUG-005 (2026-11-01 billing QA): the public /pricing Free card read
 * "Temporarily unavailable"  -  outage-style copy on the page whose whole job
 * is presenting the free tier as the entry point. FREE is never purchasable
 * (by design), but "not for sale" must not read as "broken".
 *
 * The card must say the plan is included with every account and send the
 * visitor to signup; paid and invite-only cards must not move.
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

vi.mock("@/lib/razorpay", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/razorpay")>();
  return {
    ...actual,
    // No Razorpay catalog ids in tests: FREE and ELITE are not for sale,
    // everything else resolves like the configured catalog would.
    resolveRazorpayPlan: (id: string, cycle: string) =>
      id === "FREE" || id === "ELITE" ? null : `plan_${id}_${cycle}`,
  };
});

vi.mock("@/lib/pricing-config", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/pricing-config")>();
  return { ...actual, getPricingConfig: async () => actual.DEFAULT_PRICING_CONFIG };
});

import PricingPage from "./page";

function freeCard() {
  const heading = screen.getByRole("heading", { level: 2, name: "Free" });
  const article = heading.closest("article");
  expect(article).not.toBeNull();
  return within(article as HTMLElement);
}

describe("/pricing Free card (BUG-005)", () => {
  it("frames the Free plan as included instead of an outage", async () => {
    render(await PricingPage());

    expect(freeCard().getByText("Included with every account")).toBeInTheDocument();
    expect(screen.queryByText("Temporarily unavailable")).not.toBeInTheDocument();
  });

  it("sends the Free CTA to signup", async () => {
    render(await PricingPage());

    const cta = freeCard().getByRole("link", { name: /Included with every account/ });
    expect(cta).toHaveAttribute("href", "/signup");
  });

  it("leaves the paid and invite-only cards exactly as they were", async () => {
    render(await PricingPage());

    expect(
      screen.getByRole("link", { name: /Get Creator Silver/ })
    ).toHaveAttribute("href", "/settings");
    expect(
      screen.getByRole("link", { name: /Get Creator Gold/ })
    ).toHaveAttribute("href", "/settings");
    expect(
      screen.getByText("Elite is available by invitation only after review.")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Request an invitation/ })
    ).toHaveAttribute("href", "/settings/billing?intent=creator");
  });
});
