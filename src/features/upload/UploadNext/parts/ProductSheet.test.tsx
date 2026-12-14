import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProductSheet } from "./ProductSheet";
import type { ProductData } from "../types";

const SHARED_LINK = "https://www.amazon.in/dp/B0C1X2Y3Z4?tag=getnayi-21&linkCode=ll1&language=en_IN";
const SANITIZED_LINK = "https://www.amazon.in/dp/B0C1X2Y3Z4?tag=getnayi-21&language=en_IN";

const initialProduct: ProductData = {
  title: "",
  url: "",
  mrp: "",
  price: "",
  realImageUrl: "https://cdn.test/product/real.webp",
};

function mockCheckUrl(ok = true) {
  const fetchMock = vi.fn(async () =>
    new Response(
      JSON.stringify({
        data: ok
          ? {
              ok: true,
              url: SANITIZED_LINK,
              store: { name: "Amazon India", domain: "amazon.in", approved: true },
              checkedAt: new Date().toISOString(),
            }
          : { ok: false, message: "Link must point to an approved marketplace." },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    )
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderSheet(initial: ProductData = initialProduct) {
  return render(
    <ProductSheet
      open
      onClose={vi.fn()}
      initial={initial}
      isEdit={false}
      onSave={vi.fn()}
      onRemove={vi.fn()}
      categorySlug="beauty"
    />
  );
}

function fillPricing() {
  fireEvent.change(screen.getByLabelText("Product name"), { target: { value: "Foaming face wash" } });
  fireEvent.change(screen.getByLabelText("MRP"), { target: { value: "1999" } });
  fireEvent.change(screen.getByLabelText("Selling price"), { target: { value: "1299" } });
}

function addProductButton() {
  return screen.getByRole("button", { name: "Add product" }) as HTMLButtonElement;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ProductSheet product gate", () => {
  it("enables Add product when the checked link differs from the typed link only by tracking parameters", async () => {
    mockCheckUrl();
    renderSheet();
    fireEvent.change(screen.getByLabelText("Product URL"), { target: { value: SHARED_LINK } });
    fillPricing();
    fireEvent.click(screen.getByRole("button", { name: /check link/i }));

    await waitFor(() => expect(screen.getByText(/Amazon India/)).toBeInTheDocument());
    expect(addProductButton().disabled).toBe(false);
  });

  it("does not require Good for or Skip if to save a product", async () => {
    mockCheckUrl();
    renderSheet();
    fireEvent.change(screen.getByLabelText("Product URL"), { target: { value: SANITIZED_LINK } });
    fillPricing();
    fireEvent.click(screen.getByRole("button", { name: /check link/i }));

    await waitFor(() => expect(screen.getByText(/Amazon India/)).toBeInTheDocument());
    expect(screen.getByLabelText("Good for")).toHaveValue("");
    expect(screen.getByLabelText("Skip if")).toHaveValue("");
    expect(addProductButton().disabled).toBe(false);
  });

  it("tells the user what is still missing instead of leaving a silent grey button", async () => {
    mockCheckUrl();
    renderSheet({ title: "", url: "", mrp: "", price: "", realImageUrl: "" });

    expect(addProductButton().disabled).toBe(true);
    const hint = screen.getByText(/^Still needed:/);
    expect(hint).toHaveTextContent(/paste the product link/);
    expect(hint).toHaveTextContent(/add the product name/);
    expect(hint).toHaveTextContent(/enter MRP and selling price/);
    expect(hint).toHaveTextContent(/add your photo/);
    expect(hint).toHaveAttribute("aria-live", "polite");
  });

  it("keeps the gate closed when the link check fails, and saves nothing", async () => {
    mockCheckUrl(false);
    renderSheet();
    fireEvent.change(screen.getByLabelText("Product URL"), { target: { value: "https://example.com/p/1" } });
    fillPricing();
    fireEvent.click(screen.getByRole("button", { name: /check link/i }));

    await waitFor(() => expect(screen.getByText(/approved marketplace/i)).toBeInTheDocument());
    expect(addProductButton().disabled).toBe(true);
  });
});
