import { render, screen } from "@testing-library/react";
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

describe("Discover Deals entry (removed)", () => {
  it("does not render the hard-coded Deals chip", () => {
    render(<DiscoverNext {...baseProps} />);
    expect(screen.queryByRole("button", { name: "Deals" })).not.toBeInTheDocument();
    expect(screen.queryByText("%")).not.toBeInTheDocument();
  });
});
