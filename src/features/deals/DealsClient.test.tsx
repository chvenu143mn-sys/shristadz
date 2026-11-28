import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/lib/ui/Toast";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  openStoreLink: vi.fn(),
  trackDealTap: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}));

vi.mock("@/lib/open-store", () => ({ openStoreLink: mocks.openStoreLink }));
vi.mock("@/services/analytics", () => ({ trackDealTap: mocks.trackDealTap }));

const { DealsClient } = await import("./DealsClient");

const deal = {
  id: "deal-1",
  title: "20% off shoes",
  description: "Summer sale",
  url: "https://example.com/deal",
  imageUrl: null,
  mrp: 100,
  salePrice: 80,
  discountPercent: 20,
  couponCode: "SAVE20",
  endsAt: null,
  viewCount: 0,
  tapCount: 0,
  createdAt: "2026-10-01T00:00:00.000Z",
  brand: { id: "brand-1", name: "Brand Name", username: "", image: null, verified: true },
};

function renderClient() {
  return render(
    <ToastProvider>
      <DealsClient initialItems={[deal]} categories={[]} />
    </ToastProvider>
  );
}

describe("Deals list card navigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn(async () => undefined) },
    });
  });

  it("opens the deal details page when the card is clicked", () => {
    renderClient();
    fireEvent.click(screen.getByRole("link", { name: /view details for 20% off shoes/i }));
    expect(mocks.push).toHaveBeenCalledWith("/deals/deal-1");
    expect(mocks.openStoreLink).not.toHaveBeenCalled();
  });

  it("supports keyboard activation of the card", () => {
    renderClient();
    const card = screen.getByRole("link", { name: /view details for/i });
    fireEvent.keyDown(card, { key: "Enter" });
    fireEvent.keyDown(card, { key: " " });
    expect(mocks.push).toHaveBeenCalledWith("/deals/deal-1");
  });

  it("renames the primary CTA to Show deal and navigates to details, not the store", () => {
    renderClient();
    const cta = screen.getByRole("button", { name: "Show deal" });
    fireEvent.click(cta);
    expect(mocks.push).toHaveBeenCalledWith("/deals/deal-1");
    expect(mocks.openStoreLink).not.toHaveBeenCalled();
    expect(mocks.trackDealTap).not.toHaveBeenCalled();
  });

  it("copies the coupon code without navigating or opening the store", async () => {
    renderClient();
    const copy = screen.getByRole("button", { name: "Copy coupon code SAVE20" });
    await act(async () => {
      fireEvent.click(copy);
    });
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("SAVE20");
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.openStoreLink).not.toHaveBeenCalled();
  });
});
