import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TopBar } from "./TopBar";

describe("Feed TopBar", () => {
  it("renders both tabs and marks the active one", () => {
    render(<TopBar tab="following" onTabChange={vi.fn()} soundOn onToggleSound={vi.fn()} />);
    expect(screen.getByRole("button", { name: "For You" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Following" })).toHaveAttribute("aria-pressed", "true");
  });

  it("switches tabs on tap", () => {
    const onTabChange = vi.fn();
    render(<TopBar tab="for-you" onTabChange={onTabChange} soundOn onToggleSound={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Following" }));
    expect(onTabChange).toHaveBeenCalledWith("following");
  });

  it("always exposes the sound toggle (mobile rail no longer carries it)", () => {
    const onToggleSound = vi.fn();
    render(<TopBar tab="for-you" onTabChange={vi.fn()} soundOn={false} onToggleSound={onToggleSound} />);
    const toggle = screen.getByRole("button", { name: "Unmute sound" });
    fireEvent.click(toggle);
    expect(onToggleSound).toHaveBeenCalledTimes(1);
  });
});
