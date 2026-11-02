import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DealsLoading from "./loading";

describe("deals loading skeleton", () => {
  it("paints the canvas through the design token instead of a raw hex literal", () => {
    const { container } = render(<DealsLoading />);
    const root = container.querySelector('[role="status"]');
    expect(root).not.toBeNull();
    expect(root?.getAttribute("style") ?? "").toContain("var(--color-bg)");
  });
});
