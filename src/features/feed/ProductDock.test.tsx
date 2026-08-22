import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ProductRail, type RailProduct } from "./ProductDock";
import { useRouter } from "next/navigation";

vi.mock("next/navigation", () => ({
  useRouter: vi.fn(() => ({ push: vi.fn() })),
}));

const products: RailProduct[] = [
  {
    id: "p1",
    title: "CeraVe Cleanser",
    price: 899,
    imageUrl: "https://img/x.jpg",
    realImageUrl: null,
    url: "https://www.nykaa.com/x",
    isAffiliate: false,
    storeName: "Nykaa",
    goodFor: "Dry skin",
    skipIf: null,
    urlCheckedAt: null,
  },
  {
    id: "p2",
    title: "Sunscreen SPF50",
    price: 499,
    imageUrl: "https://img/y.jpg",
    realImageUrl: "https://img/y-real.jpg",
    url: "https://www.amazon.in/y",
    isAffiliate: true,
    storeName: "Amazon India",
    goodFor: null,
    skipIf: null,
    urlCheckedAt: null,
  },
];

describe("ProductRail", () => {
  beforeEach(() => {
    vi.mocked(useRouter).mockReturnValue({ push: vi.fn() } as never);
  });

  it("renders all products as buttons with price and store", () => {
    render(<ProductRail products={products} onOpen={vi.fn()} />);
    expect(screen.getByRole("button", { name: /CeraVe Cleanser/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sunscreen SPF50/ })).toBeInTheDocument();
    expect(screen.getByText(/₹899 · Nykaa/)).toBeInTheDocument();
    expect(screen.getByText(/₹499 · Amazon India/)).toBeInTheDocument();
  });

  it("shows affiliate status and fallback link-checked status", () => {
    render(<ProductRail products={products} onOpen={vi.fn()} />);
    expect(screen.getByText("Affiliate link")).toBeInTheDocument();
    expect(screen.getByText("Link checked")).toBeInTheDocument();
  });

  it("shows the check date when urlCheckedAt is set", () => {
    const past = new Date("2020-05-04T00:00:00Z");
    const pastDiffYear = past.getFullYear() !== new Date().getFullYear();
    const expectedPast = `Link checked ${past.getDate()} ${past.toLocaleDateString("en-US", { month: "short" })}${pastDiffYear ? ` ${past.getFullYear()}` : ""}`;
    const checked: RailProduct[] = [
      { ...products[0], urlCheckedAt: new Date().toISOString() },
      { ...products[1], isAffiliate: false, urlCheckedAt: past.toISOString() },
    ];
    render(<ProductRail products={checked} onOpen={vi.fn()} />);
    expect(screen.getByText("Link checked today")).toBeInTheDocument();
    expect(screen.getByText(expectedPast)).toBeInTheDocument();
  });

  it("calls onOpen with the tapped product instead of navigating", () => {
    const push = vi.fn();
    vi.mocked(useRouter).mockReturnValue({ push } as never);
    const onOpen = vi.fn();
    render(<ProductRail products={products} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole("button", { name: /CeraVe Cleanser/ }));
    expect(onOpen).toHaveBeenCalledWith(products[0]);
    expect(push).not.toHaveBeenCalled();
  });

  it("renders nothing when empty", () => {
    const { container } = render(<ProductRail products={[]} onOpen={vi.fn()} />);
    expect(container.querySelector("[data-testid='product-rail']")).not.toBeInTheDocument();
  });

  it("renders nothing without an onOpen handler", () => {
    const { container } = render(<ProductRail products={products} />);
    expect(container.querySelector("[data-testid='product-rail']")).not.toBeInTheDocument();
  });
});
