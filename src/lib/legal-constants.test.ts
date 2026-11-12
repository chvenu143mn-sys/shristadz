import { describe, expect, it } from "vitest";
import { ADULT_AGE, MIN_SIGNUP_AGE } from "./legal-constants";

describe("legal-constants (India DPDP age gate)", () => {
  it("locks the minimum signup age at 13", () => {
    expect(MIN_SIGNUP_AGE).toBe(13);
  });

  it("locks the adult threshold at 18 (DPDP child definition)", () => {
    expect(ADULT_AGE).toBe(18);
  });

  it("keeps the adult threshold above the minimum", () => {
    expect(ADULT_AGE).toBeGreaterThan(MIN_SIGNUP_AGE);
  });
});
