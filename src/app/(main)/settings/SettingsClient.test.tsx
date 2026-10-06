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
