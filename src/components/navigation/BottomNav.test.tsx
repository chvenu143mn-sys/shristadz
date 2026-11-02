import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { pathnameMock, roleRef, unreadRef } = vi.hoisted(() => ({
  pathnameMock: vi.fn(() => "/feed"),
  roleRef: { current: null as string | null },
  unreadRef: { current: 0 },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => pathnameMock(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}));

vi.mock("@/hooks", () => ({
  useUnreadCount: () => ({ count: unreadRef.current, loading: false, refetch: vi.fn() }),
  useFlowRole: () => ({ role: roleRef.current, loading: false, refresh: vi.fn() }),
  useShare: () => ({ share: vi.fn() }),
  useFollow: () => ({ following: false, toggle: vi.fn(), busy: false, isOwn: false }),
  useDebouncedValue: (v: unknown) => v,
  debounce: () => vi.fn(),
}));

import { BottomNav, SideNav } from "./BottomNav";

describe("nav Deals slot (replaces upload for everyone)", () => {
  it("guest bottom nav shows the Deals accent button and never an upload link", () => {
    roleRef.current = null;
    render(<BottomNav />);
    expect(document.querySelector('a.sh-nav-cta[href="/deals"]')).not.toBeNull();
    expect(document.querySelector('a[href="/upload"]')).toBeNull();
  });

  it("CREATOR bottom nav shows the same Deals accent button (role gate removed)", () => {
    roleRef.current = "CREATOR";
    render(<BottomNav />);
    expect(document.querySelector('a.sh-nav-cta[href="/deals"]')).not.toBeNull();
    expect(document.querySelector('a[href="/upload"]')).toBeNull();
  });

  it("keeps the four regular nav items untouched (Saved moved to the side nav foot)", () => {
    roleRef.current = null;
    render(<BottomNav />);
    expect(document.querySelectorAll(".sh-nav-link")).toHaveLength(4);
    expect(document.querySelector('a.sh-nav-cta[href="/deals"]')).not.toBeNull();
  });

  it("guest side nav shows the Deals accent block and never an upload link", () => {
    roleRef.current = null;
    render(<SideNav />);
    expect(document.querySelector('a.sh-sidenav-cta[href="/deals"]')).not.toBeNull();
    expect(document.querySelector('a[href="/upload"]')).toBeNull();
  });

  it("CREATOR side nav shows the same Deals accent block (role gate removed)", () => {
    roleRef.current = "CREATOR";
    render(<SideNav />);
    expect(document.querySelector('a.sh-sidenav-cta[href="/deals"]')).not.toBeNull();
    expect(document.querySelector('a[href="/upload"]')).toBeNull();
  });
});
