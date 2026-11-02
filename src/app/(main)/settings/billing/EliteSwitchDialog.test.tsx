import { render, screen, fireEvent } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EliteSwitchDialog } from "./EliteSwitchDialog";

const base = {
  open: true,
  currentPlanName: "Creator Gold",
  validUntil: "2027-01-01T00:00:00.000Z",
  onConfirm: vi.fn(),
  onCancel: vi.fn(),
};

describe("EliteSwitchDialog", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders nothing while closed", () => {
    const { container } = render(<EliteSwitchDialog {...base} open={false} />);
    expect(container.firstChild).toBeNull();
  });

  it("names the plan being given up", () => {
    render(<EliteSwitchDialog {...base} />);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(screen.getByText("Switch to Elite?")).toBeTruthy();
    expect(screen.getByText(/Creator Gold will no longer be available/)).toBeTruthy();
  });

  it("says plainly that the old plan is not refunded or carried over", () => {
    render(<EliteSwitchDialog {...base} />);
    expect(screen.getByText(/not refunded or carried over/)).toBeTruthy();
  });

  it("blocks the switch until the creator ticks the acknowledgement", () => {
    const onConfirm = vi.fn();
    render(<EliteSwitchDialog {...base} onConfirm={onConfirm} />);

    const confirm = screen.getByRole("button", { name: "Switch to Elite" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);

    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("checkbox"));
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("offers the way out under the plan's own name, and never triggers the switch", () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(<EliteSwitchDialog {...base} onCancel={onCancel} onConfirm={onConfirm} />);

    fireEvent.click(screen.getByRole("button", { name: "Keep Creator Gold" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("cannot confirm or cancel mid-flight", () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(<EliteSwitchDialog {...base} busy onCancel={onCancel} onConfirm={onConfirm} />);

    const confirm = screen.getByRole("button", { name: "Switching…" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Keep Creator Gold" }));
    expect(onCancel).not.toHaveBeenCalled();
  });
});
