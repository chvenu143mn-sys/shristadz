import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Regression guard for the onboarding Skip button.
 *
 * `.au-skipBtn::after` is an invisible `position: absolute; inset: -6px` layer
 * that widens the tap target. It is only correct when the button itself is
 * positioned: otherwise the pseudo-element resolves against the nearest
 * positioned ancestor — `.au-onboardingMain`, which is `position: relative` and
 * covers the whole screen — so the "tap target" becomes a full-screen overlay
 * that swallows every pointer event.
 *
 * That is not hypothetical. It shipped, and it made onboarding impossible to
 * complete: Playwright logged
 *
 *   <button type="button" class="au-skipBtn">Skip</button> … intercepts pointer events
 *
 * while trying to click the Next button, and the run timed out after 180 s.
 *
 * A stylesheet assertion is the right level here because the defect is pure CSS
 * geometry: happy-dom does no hit-testing, so a DOM test cannot observe it.
 */
describe("onboarding Skip tap target", () => {
  const css = readFileSync(join(process.cwd(), "src/features/auth/auth.css"), "utf8");

  const rule = (selector: string): string =>
    css.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`))?.[1] ?? "";

  it("keeps the ::after tap target anchored to the button", () => {
    expect(rule(".au-skipBtn::after")).toMatch(/position\s*:\s*absolute\s*;/);
    expect(rule(".au-skipBtn::after")).toMatch(/inset\s*:\s*-6px\s+-6px\s*;/);
    // The load-bearing property. Remove it and the layer covers the screen.
    expect(rule(".au-skipBtn")).toMatch(/position\s*:\s*relative\s*;/);
  });

  it("still lets the Skip button render as an inline control", () => {
    // Guards against a future rewrite that "fixes" the position but drops the
    // sizing that makes the tap target meaningful in the first place.
    const base = rule(".au-skipBtn");
    expect(base).toMatch(/display\s*:\s*inline-flex\s*;/);
    expect(base).toMatch(/height\s*:\s*32px\s*;/);
    expect(base).toMatch(/min-width\s*:\s*56px\s*;/);
  });

  it("does not rely on an ancestor being positioned for correctness", () => {
    // .au-onboardingMain is positioned, but the tap target must not depend on
    // that: anchoring to it is exactly the bug. Assert the button is positioned
    // independently of any ancestor rule.
    const skipBlock = rule(".au-skipBtn");
    expect(skipBlock).toMatch(/position\s*:\s*relative\s*;/);
  });
});
