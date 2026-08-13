import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ProductRail } from "./ProductDock";

vi.mock("@/providers/feed-context", () => ({
  useFeedAuth: () => ({ authState: "AUTHENTICATED" }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const products = [
  { title: "CeraVe Cleanser", price: 899, imageUrl: "https://img/x.jpg", url: "https://brand.com/x" },
  { title: "Sunscreen SPF50", price: 499, imageUrl: "https://img/y.jpg", url: "https://brand.com/y" },
];

describe("ProductRail", () => {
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
});
