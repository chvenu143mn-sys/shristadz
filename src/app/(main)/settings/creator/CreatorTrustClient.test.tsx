import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/useBack", () => ({ useBack: () => vi.fn() }));

import { CreatorTrustClient } from "./CreatorTrustClient";

function statusPayload(overrides: Record<string, unknown> = {}) {
  return {
    allowance: {
      reason: null,
      holdEndsAt: null,
      monthly: { used: 1, limit: 4, remaining: 3 },
      daily: { used: 4, limit: 20, remaining: 16 },
      liveStrikes: 0,
      autoPublishEligible: false,
      approvalsSinceStrike: 4,
      hold: null,
    },
    verdictCount: 4,
    thresholds: { approvals: 10, strikeWindowDays: 90, strikesBeforeHold: 3 },
    copy: {
      eligible: "You're eligible for auto-publish.",
      progress: "4 of 10 consecutive approvals since your last strike.",
      decay: "A strike resets your approval streak. Only new approvals rebuild it.",
    },
    ...overrides,
  };
}

function mockStatus(payload: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => payload }))
  );
}

describe("Creator status page", () => {
  beforeEach(() => {
    mockStatus(statusPayload());
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows an automatically updated approval checklist and the site-wide switch dependency", async () => {
    render(<CreatorTrustClient />);

    expect(await screen.findByText("Not eligible yet")).toBeInTheDocument();
    expect(screen.getByText("4 of 10 approvals")).toBeInTheDocument();
    expect(screen.getByText("6 more approvals needed")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Approval checklist" })).toHaveTextContent(
      "Approval 1Approval 2Approval 3Approval 4Approval 5Approval 6Approval 7Approval 8Approval 9Approval 10"
    );
    expect(screen.getByText(/site-wide switch is on/i)).toBeInTheDocument();
  });

  it("shows daily and monthly upload allowances as separate limits", async () => {
    render(<CreatorTrustClient />);

    expect(await screen.findByText("Daily uploads")).toBeInTheDocument();
    expect(screen.getByText("4 of 20 used")).toBeInTheDocument();
    expect(screen.getByText("16 remaining today")).toBeInTheDocument();
    expect(screen.getByText("Monthly uploads")).toBeInTheDocument();
    expect(screen.getByText("1 of 4 used")).toBeInTheDocument();
    expect(screen.getByText("3 remaining this month")).toBeInTheDocument();
  });

  it("states eligibility without implying it is currently publishing", async () => {
    const payload = statusPayload({
      allowance: {
        ...(statusPayload().allowance as object),
        autoPublishEligible: true,
        approvalsSinceStrike: 10,
      },
    });
    mockStatus(payload);
    render(<CreatorTrustClient />);

    expect(await screen.findByText("Eligible for auto-publish")).toBeInTheDocument();
    expect(screen.getByText(/site-wide switch is on/i)).toBeInTheDocument();
    expect(screen.getByText("10 of 10 approvals")).toBeInTheDocument();
  });

  it("moves the longer strike explanation into the FAQ and preserves active hold details", async () => {
    const payload = statusPayload({
      allowance: {
        ...(statusPayload().allowance as object),
        liveStrikes: 2,
        hold: {
          startsAt: "2026-11-01T00:00:00.000Z",
          endsAt: "2026-11-10T00:00:00.000Z",
          source: "ADMIN",
          reason: "Please review the community guidelines.",
        },
      },
    });
    mockStatus(payload);
    render(<CreatorTrustClient />);

    expect(await screen.findByText("2 live strikes in the last 90 days")).toBeInTheDocument();
    expect(screen.getByText("Hold set by Getnayi")).toBeInTheDocument();
    expect(screen.getByText("Please review the community guidelines.")).toBeInTheDocument();
    expect(screen.getByText("Creator status FAQ")).toBeInTheDocument();
    const faq = screen.getByText("How do strikes affect my approval progress?");
    fireEvent.click(faq);
    expect(screen.getByText(/Only new approvals rebuild it/)).toBeInTheDocument();
  });
});
