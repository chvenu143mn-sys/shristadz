import { describe, expect, it } from "vitest";
import { colors } from "./colors";

function luminance(hex: string): number {
  const v = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(v.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(fg: string, bg: string): number {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

describe("design tokens carry readable pairings", () => {
  it.each([
    ["ink", colors.ink],
    ["ink2", colors.ink2],
    ["ink3", colors.ink3],
    ["ink4", colors.ink4],
    ["accent", colors.accent],
  ])("%s is AA on the canvas", (_name, value) => {
    expect(ratio(value as string, colors.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("filled CTA ink is AA on the accent fill and on the pressed fill", () => {
    expect(ratio(colors.accentInk, colors.accentCta)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(colors.accentInk, colors.accentPress)).toBeGreaterThanOrEqual(4.5);
  });

  it("accent text is AA on the elevated surface", () => {
    expect(ratio(colors.accent, colors.surface2)).toBeGreaterThanOrEqual(4.5);
  });

  it("ink stays AA on every surface step it can sit on", () => {
    for (const surface of [colors.surface, colors.surface2, colors.surface3, colors.surfaceElevated]) {
      expect(ratio(colors.ink2, surface)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
