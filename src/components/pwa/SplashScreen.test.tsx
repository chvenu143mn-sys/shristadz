import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { pathnameMock } = vi.hoisted(() => ({
  pathnameMock: vi.fn(() => "/feed"),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => pathnameMock(),
}));

import { SplashScreen } from "./SplashScreen";

const splash = () => document.querySelector('div[aria-hidden="true"][style*="position: fixed"]');

describe("SplashScreen on the landing feed", () => {
  beforeEach(() => {
    sessionStorage.clear();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  });

  it("never covers the feed and still records the dismissal", () => {
    pathnameMock.mockReturnValue("/");
    const { rerender } = render(<SplashScreen />);
    expect(splash()).toBeNull();
    expect(sessionStorage.getItem("getnayi:splash-shown")).toBe("1");

    pathnameMock.mockReturnValue("/feed");
    rerender(<SplashScreen />);
    expect(splash()).toBeNull();
  });

  it("keeps the launch screen on other routes", () => {
    pathnameMock.mockReturnValue("/login");
    render(<SplashScreen />);
    expect(splash()).not.toBeNull();
    expect(sessionStorage.getItem("getnayi:splash-shown")).toBeNull();
  });
});
