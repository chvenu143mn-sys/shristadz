import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}));

import { DiscoverNext } from "./DiscoverNext";

const baseProps = {
  videos: [],
  newest: [],
  products: [],
  creators: [],
  brands: [],
  categories: [],
  loadError: null,
  canUpload: false,
};

describe("Discover Deals entry (ungated)", () => {
  it("renders the Deals chip without a hasDeals prop", () => {
    render(<DiscoverNext {...baseProps} />);
    expect(screen.getByRole("button", { name: "Deals" })).toBeInTheDocument();
  });

  it("navigates to /deals when tapped", () => {
    render(<DiscoverNext {...baseProps} />);
    fireEvent.click(screen.getByRole("button", { name: "Deals" }));
    expect(pushMock).toHaveBeenCalledWith("/deals");
  });
});
