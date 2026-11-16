import { render, screen, act, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { StuckUserDetector, useStuckDetection } from "./StuckUserDetector";

let currentPath = "/settings/notifications";

vi.mock("next/navigation", () => ({
  usePathname: () => currentPath,
}));

const trackStuckUser = vi.fn();
vi.mock("@/services/analytics", () => ({
  trackStuckUser: (...args: unknown[]) => trackStuckUser(...args),
}));

const IDLE_MS = 90_000;

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function fireActivity() {
  act(() => {
    fireEvent.keyDown(window, { key: "a" });
  });
}

describe("StuckUserDetector", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    trackStuckUser.mockClear();
    currentPath = "/settings/notifications";
    document.body.innerHTML = "";
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders nothing before the idle threshold", () => {
    render(<StuckUserDetector />);
    advance(IDLE_MS - 1);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("shows the card after the idle threshold on a non-excluded surface", () => {
    render(<StuckUserDetector />);
    advance(IDLE_MS);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(screen.getByText("Seem stuck?")).toBeTruthy();
    expect(screen.getByText(/Nothing has happened for a while/)).toBeTruthy();
  });

  it.each([
    ["root feed", "/"],
    ["feed route", "/feed"],
    ["feed subroute", "/feed/discover"],
    ["video playback", "/video/abc-123"],
  ])("never shows on excluded surface: %s", (_label, path) => {
    currentPath = path;
    render(<StuckUserDetector />);
    advance(IDLE_MS * 2);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("resets the idle clock on activity", () => {
    render(<StuckUserDetector />);
    advance(IDLE_MS - 5_000);
    fireActivity();
    advance(IDLE_MS - 5_000);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    advance(5_001);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("reports stuck:reload and reloads on Reload page", () => {
    const reload = vi.spyOn(window.location, "reload").mockImplementation(() => {});
    render(<StuckUserDetector />);
    advance(IDLE_MS);
    fireEvent.click(screen.getByRole("button", { name: /Reload page/i }));
    expect(trackStuckUser).toHaveBeenCalledWith("stuck:reload", currentPath);
    expect(reload).toHaveBeenCalledTimes(1);
    reload.mockRestore();
  });

  it("builds the mailto feedback link with the current path", () => {
    currentPath = "/settings/notifications";
    render(<StuckUserDetector />);
    advance(IDLE_MS);
    const link = screen.getByRole("link", { name: /Send feedback/i }) as HTMLAnchorElement;
    expect(link.href).toContain("mailto:support@getnayi.com");
    expect(link.href).toContain(encodeURIComponent("Feedback — stuck on /settings/notifications"));
  });

  it("dismisses on Esc", () => {
    render(<StuckUserDetector />);
    advance(IDLE_MS);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("dismisses on the X button", () => {
    render(<StuckUserDetector />);
    advance(IDLE_MS);
    fireEvent.click(screen.getByRole("button", { name: /Dismiss/i }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("exposes useStuckDetection for programmatic use", () => {
    let result: ReturnType<typeof useStuckDetection> | undefined;
    function Probe() {
      result = useStuckDetection();
      return null;
    }
    render(<Probe />);
    advance(IDLE_MS);
    expect(result?.visible).toBe(true);
    expect(result?.pathname).toBe(currentPath);
    act(() => result?.dismiss());
    expect(result?.visible).toBe(false);
  });
});
