import { describe, it, expect } from "vitest";
import { isPublicPath } from "./state";

describe("guest allowlist", () => {
  it("lets a signed-out visitor reach the legacy creator entry point", () => {
    expect(isPublicPath("/become-creator")).toBe(true);
  });

  it("still requires a session for the billing page it forwards to", () => {
    expect(isPublicPath("/settings/billing")).toBe(false);
  });
});
