import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { SkeletonCards, SkeletonPanel, SkeletonRows } from "./Skeleton";

describe("admin loading skeletons", () => {
  it("announces the load without rendering visible text", () => {
    render(<SkeletonRows label="Loading users…" rows={3} />);

    const region = screen.getByRole("status");
    expect(region).toHaveAttribute("aria-busy", "true");
    expect(region).toHaveAttribute("aria-live", "polite");

    const label = screen.getByText("Loading users…");
    expect(label).toHaveClass("sr-only");
  });

  it("keeps decorative blocks out of the accessibility tree", () => {
    render(<SkeletonRows label="Loading users…" rows={3} />);

    const region = screen.getByRole("status");
    const decorative = region.querySelector('[aria-hidden="true"]');
    expect(decorative).not.toBeNull();
    expect(decorative?.children).toHaveLength(4); // header strip + 3 rows
  });

  it("renders the card and panel variants with their own labels", () => {
    const { unmount } = render(<SkeletonCards label="Loading overview…" count={2} />);
    expect(screen.getByText("Loading overview…")).toHaveClass("sr-only");
    unmount();

    render(<SkeletonPanel label="Loading document…" lines={2} />);
    expect(screen.getByText("Loading document…")).toHaveClass("sr-only");
  });
});
