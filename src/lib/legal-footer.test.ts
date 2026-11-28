import { describe, expect, it } from "vitest";

import { shouldShowLegalFooter } from "./legal-footer";

describe("shouldShowLegalFooter", () => {
  it("shows the footer on public info and legal pages", () => {
    for (const path of [
      "/about",
      "/help",
      "/contact",
      "/privacy",
      "/pricing",
      "/legal/terms",
      "/legal/cookies",
      "/about/",
    ]) {
      expect(shouldShowLegalFooter(path), path).toBe(true);
    }
  });

  it("hides the footer on app surfaces", () => {
    for (const path of [
      "/",
      "/feed",
      "/discover",
      "/search",
      "/deals",
      "/deals/deal-1",
      "/activity",
      "/profile",
      "/settings",
      "/settings/legal/consent",
      "/upload",
      "/saved",
      "/trending",
      "/categories",
      undefined,
    ]) {
      expect(shouldShowLegalFooter(path), String(path)).toBe(false);
    }
  });
});
