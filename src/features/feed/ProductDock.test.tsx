import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ProductRail } from "./ProductDock";
import { useFeedAuth } from "@/providers/feed-context";
import { useRouter } from "next/navigation";

vi.mock("@/providers/feed-context", () => ({
  useFeedAuth: vi.fn(() => ({ authState: "AUTHENTICATED" })),
}));

vi.mock("next/navigation", () => ({
  useRouter: vi.fn(() => ({ push: vi.fn() })),
}));

const products = [
  { id: "p1", title: "CeraVe Cleanser", price: 899, imageUrl: "https://img/x.jpg", url: "https://brand.com/x" },
  { id: "p2", title: "Sunscreen SPF50", price: 499, imageUrl: "https://img/y.jpg", url: "https://brand.com/y" },
];

describe("ProductRail", () => {
  beforeEach(() => {
    vi.mocked(useFeedAuth).mockReturnValue({ authState: "AUTHENTICATED", userId: null } as never);
    vi.mocked(useRouter).mockReturnValue({ push: vi.fn() } as never);
  });

  it("renders all products as buttons", () => {
    render(<ProductRail products={products} />);
    expect(screen.getByRole("button", { name: /CeraVe Cleanser/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sunscreen SPF50/ })).toBeInTheDocument();
  });

  it("renders prices", () => {
    render(<ProductRail products={products} />);
    expect(screen.getByText("₹899")).toBeInTheDocument();
  });

  it("renders nothing when empty", () => {
    const { container } = render(<ProductRail products={[]} />);
    expect(container.querySelector("[data-testid='product-rail']")).not.toBeInTheDocument();
  });

  it("navigates to the product page on tap", () => {
    const push = vi.fn();
    vi.mocked(useRouter).mockReturnValue({ push } as never);
    render(<ProductRail products={products} />);
    fireEvent.click(screen.getByRole("button", { name: /CeraVe Cleanser/ }));
    expect(push).toHaveBeenCalledWith("/product/p1");
  });

  it("routes guests to login with product redirect", () => {
    const push = vi.fn();
    vi.mocked(useRouter).mockReturnValue({ push } as never);
    vi.mocked(useFeedAuth).mockReturnValue({ authState: "ANONYMOUS", userId: null } as never);
    render(<ProductRail products={products} />);
    fireEvent.click(screen.getByRole("button", { name: /CeraVe Cleanser/ }));
    expect(push).toHaveBeenCalledWith("/login?redirect=%2Fproduct%2Fp1");
  });
});
