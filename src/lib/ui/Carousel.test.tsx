import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { Carousel } from "./Carousel";

describe("Carousel Component", () => {
  const items = ["a", "b", "c"];

  it("renders all items via renderItem", () => {
    render(
      <Carousel items={items} ariaLabel="Products" renderItem={(it) => <span key={it}>{it}</span>} />
    );
    expect(screen.getByText("a")).toBeInTheDocument();
    expect(screen.getByText("c")).toBeInTheDocument();
  });

  it("applies scroll-snap classes and list semantics", () => {
    const { container } = render(
      <Carousel items={items} ariaLabel="Products" renderItem={(it) => <span key={it}>{it}</span>} />
    );
    const scroller = container.querySelector("[data-testid='carousel-scroller']")!;
    expect(scroller.className).toContain("snap-x");
    expect(scroller.className).toContain("snap-mandatory");
    expect(scroller.getAttribute("role")).toBe("list");
    expect(screen.getByLabelText("Products")).toBeInTheDocument();
  });

  it("keyboard arrows scroll one card", () => {
    const scrollBySpy = vi.fn();
    const original = HTMLElement.prototype.scrollBy;
    Object.defineProperty(HTMLElement.prototype, "scrollBy", {
      value: scrollBySpy,
      configurable: true,
      writable: true,
    });
    render(
      <Carousel items={items} ariaLabel="Products" renderItem={(it) => <span key={it}>{it}</span>} />
    );
    fireEvent.keyDown(screen.getByRole("list"), { key: "ArrowRight" });
    expect(scrollBySpy).toHaveBeenCalled();
    if (original) {
      Object.defineProperty(HTMLElement.prototype, "scrollBy", {
        value: original,
        configurable: true,
        writable: true,
      });
    } else {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollBy;
    }
  });
});
