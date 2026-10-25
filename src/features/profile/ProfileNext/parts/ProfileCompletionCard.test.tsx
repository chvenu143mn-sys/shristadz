import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}));

import { ProfileCompletionCard } from "./ProfileCompletionCard";

beforeEach(() => {
  sessionStorage.clear();
});

describe("ProfileCompletionCard step list", () => {
  it("counts the first-post step for a creator", () => {
    render(<ProfileCompletionCard hasAvatar hasName hasBio hasPost={false} canUpload />);
    expect(screen.getByRole("status").textContent).toContain("Post first review");
  });

  it("drops the first-post step for a viewer who cannot upload", () => {
    render(<ProfileCompletionCard hasAvatar hasName hasBio hasPost={false} canUpload={false} />);
    // The three profile steps are all satisfied, so the card is simply absent  - 
    // never a permanent, uncompletable "Post first review" step.
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText(/Post first review/)).toBeNull();
  });

  it("still shows the profile steps to a non-creator who has work left", () => {
    render(<ProfileCompletionCard hasAvatar={false} hasName={false} hasBio={false} hasPost={false} canUpload={false} />);
    const text = screen.getByRole("status").textContent ?? "";
    expect(text).toContain("Add avatar");
    expect(text).not.toContain("Post first review");
  });
});
