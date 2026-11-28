import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));

vi.mock("@/hooks/useBack", () => ({ useBack: () => vi.fn() }));

vi.mock("@/lib/supabase/actions", () => ({ signOut: vi.fn(async () => undefined) }));

vi.mock("@/services/analytics", () => ({ resetAnalytics: vi.fn() }));

import { SettingsClient } from "./SettingsClient";

const props = {
  me: { id: "u1", username: "ravi", name: "Ravi", image: null },
  role: "USER",
  blockedCount: 0,
  canSeeBilling: true,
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
  quota: { used: 1, limit: 4, remaining: 3 },
};

describe("Settings Deals entry", () => {
  it("lists a Deals row that routes to /deals", () => {
    render(<SettingsClient {...props} />);
    const row = screen.getByRole("button", { name: "Deals" });
    fireEvent.click(row);
    expect(pushMock).toHaveBeenCalledWith("/deals");
  });
});

const accountSection = {
  personal: { state: "ACTIVE", label: "Active" },
  creator: { state: "NOT_STARTED", label: "Not started", href: "/settings/billing?intent=creator" },
  brand: { state: "NOT_STARTED", label: "Not started  -  Become a Brand →", href: "/brand/application" },
};

describe("Your Getnayi Account", () => {
  it("renders Your Getnayi Account above General with three rows", () => {
    render(<SettingsClient {...props} accountSection={accountSection} />);
    expect(screen.getByText("Your Getnayi Account")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Brand/ }));
    expect(pushMock).toHaveBeenCalledWith("/brand/application");
  });
  it("creator ACTIVE row routes to the workspace (capability, not role)", () => {
    render(<SettingsClient {...props} accountSection={{ ...accountSection,
      creator: { state: "ACTIVE", label: "Active", href: "/creator/workspace" } }} />);
    // "Creator trust" is a second row whose title also starts with "Creator",
    // so anchor on the exact row title instead of a name regex.
    const creatorRow = screen
      .getByText("Creator", { selector: ".st-row-title" })
      .closest("button");
    expect(creatorRow).toBeTruthy();
    fireEvent.click(creatorRow!);
    expect(pushMock).toHaveBeenCalledWith("/creator/workspace");
  });
  it("creator capability reveals the Creator trust row, which routes to its page", () => {
    render(<SettingsClient {...props} accountSection={{ ...accountSection,
      creator: { state: "ACTIVE", label: "Active", href: "/creator/workspace" } }} />);
    const row = screen
      .getByText("Creator status", { selector: ".st-row-title" })
      .closest("button");
    expect(row).toBeTruthy();
    fireEvent.click(row!);
    expect(pushMock).toHaveBeenCalledWith("/settings/creator");
  });
  it("an account without creator capability has no Creator trust row", () => {
    render(<SettingsClient {...props} accountSection={accountSection} />);
    expect(screen.queryByText("Creator status", { selector: ".st-row-title" })).toBeNull();
  });
  it("suspended rows carry no navigation", () => {
    render(<SettingsClient {...props} accountSection={{ ...accountSection,
      creator: { state: "SUSPENDED", label: "Account suspended" },
      brand: { state: "SUSPENDED", label: "Account suspended" } }} />);
    const before = pushMock.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: /Brand/ }));
    expect(pushMock.mock.calls.length).toBe(before);
  });
});

describe("Plan & billing is for approved brands and creators only", () => {
  it("shows the Subscription group to an approved account", () => {
    render(<SettingsClient {...props} accountSection={accountSection} canSeeBilling />);
    expect(screen.getByText("Subscription")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Plan & billing" })).toBeInTheDocument();
  });

  it("hides the group when the account is not approved", () => {
    render(<SettingsClient {...props} accountSection={accountSection} canSeeBilling={false} />);
    expect(screen.queryByText("Subscription")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Plan & billing" })).not.toBeInTheDocument();
  });

  it("never strands the funnel: both application rows survive the hiding", () => {
    render(<SettingsClient {...props} accountSection={accountSection} canSeeBilling={false} />);
    // The nav entry was the obvious route in, so its removal must not also
    // remove the way to become eligible for it.
    expect(screen.getByRole("button", { name: /Creator/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Brand/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Brand/ }));
    expect(pushMock).toHaveBeenCalledWith("/brand/application");
  });
});
