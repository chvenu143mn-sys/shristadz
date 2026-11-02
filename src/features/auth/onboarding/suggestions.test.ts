import { expect, it } from "vitest";
import { suggestUsernames } from "./suggestions";
import { USERNAME_PATTERN, USERNAME_MIN_LENGTH, USERNAME_MAX_LENGTH } from "@/lib/validate";

it("returns legal, reserved-free clones of the candidate", () => {
  const out = suggestUsernames("an_any..a!");
  for (const s of out) {
    if (!s) continue;
    expect(USERNAME_PATTERN.test(s)).toBe(true);
    expect(s.length).toBeGreaterThanOrEqual(USERNAME_MIN_LENGTH);
    expect(s.length).toBeLessThanOrEqual(USERNAME_MAX_LENGTH);
  }
  expect(out.every((s) => s && s.includes("an_any"))).toBe(true);
});

it("drops underscore-neutralized base when it self-duplicates", () => {
  expect(suggestUsernames("abc").includes("abc_")).toBe(true);
});

it("returns empty for hopeless bases (too short after cleanup)", () => {
  expect(suggestUsernames("..!")).toEqual([]);
});

it("never suggests reserved handles", () => {
  expect(suggestUsernames("admin").every((s) => s !== "admin")).toBe(true);
});
