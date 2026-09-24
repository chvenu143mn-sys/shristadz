import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TopBar } from "./TopBar";

describe("Feed TopBar", () => {
  it("renders both tabs and marks the active one", () => {
    render(<TopBar tab="following" onTabChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "For You" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Following" })).toHaveAttribute("aria-pressed", "true");
  });

  it("switches tabs on tap", () => {
    const onTabChange = vi.fn();
    render(<TopBar tab="for-you" onTabChange={onTabChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Following" }));
    expect(onTabChange).toHaveBeenCalledWith("following");
  });
});
