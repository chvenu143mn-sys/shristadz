import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/lib/ui/Toast";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  openStoreLink: vi.fn(),
  trackDealTap: vi.fn(),
  fetch: vi.fn(async () => ({ ok: true })),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}));
vi.mock("@/lib/open-store", () => ({ openStoreLink: mocks.openStoreLink }));
vi.mock("@/services/analytics", () => ({ trackDealTap: mocks.trackDealTap }));

const { DealDetailClient } = await import("./DealDetailClient");

const deal = {
  id: "deal-1",
  title: "20% off shoes",
  description: "Summer sale on running shoes",
  url: "https://example.com/deal",
  imageUrl: null,
  mrp: 100,
  salePrice: 80,
  discountPercent: 20,
  couponCode: "SAVE20",
  endsAt: "2026-10-31T00:00:00.000Z",
  viewCount: 0,
  tapCount: 0,
  createdAt: "2026-10-01T00:00:00.000Z",
  videoId: null,
  brand: { id: "brand-1", name: "Brand Name", username: "", image: null, verified: true },
  products: [],
};

function renderDetail() {
  return render(
    <ToastProvider>
      <DealDetailClient deal={deal} />
    </ToastProvider>
  );
}

describe("deal details page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", mocks.fetch);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn(async () => undefined) },
    });
  });

  it("renders full deal details including a highlighted coupon and a Shop action", () => {
    renderDetail();
    expect(screen.getByRole("heading", { name: "20% off shoes" })).toBeInTheDocument();
    expect(screen.getByText("Brand Name")).toBeInTheDocument();
    expect(screen.getByText("Summer sale on running shoes")).toBeInTheDocument();
    expect(screen.getByText("₹80")).toBeInTheDocument();
    expect(screen.getByText("₹100")).toBeInTheDocument();
    expect(screen.getByText("20% off", { selector: ".dd-discount" })).toBeInTheDocument();
    expect(screen.getByText(/31 Oct 2026/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /copy coupon code SAVE20/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Shop" })).toBeInTheDocument();
  });

  it("opens the tracked store link only from the Shop button", () => {
    renderDetail();
    fireEvent.click(screen.getByRole("button", { name: "Shop" }));
    expect(mocks.trackDealTap).toHaveBeenCalledWith("deal-1", "deals_page");
    expect(mocks.fetch).toHaveBeenCalledWith("/api/deals/deal-1/tap", { method: "POST" });
    expect(mocks.openStoreLink).toHaveBeenCalledWith("https://example.com/deal", "deal-1");
  });

  it("copies the coupon code without opening the store", async () => {
    renderDetail();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /copy coupon code SAVE20/i }));
    });
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("SAVE20");
    expect(mocks.openStoreLink).not.toHaveBeenCalled();
  });
});
