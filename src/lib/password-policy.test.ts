import { describe, it, expect } from "vitest";
import {
  PASSWORD_RULES,
  passwordChecklist,
  passwordPasses,
  firstUnmetRule,
  friendlyAuthError,
} from "./password-policy";

describe("password checklist", () => {
  it("mirrors the enforced policy: 8-128 + all four character classes", () => {
    expect(PASSWORD_RULES.map((r) => r.id)).toEqual(["length", "upper", "lower", "digit", "symbol", "max"]);
  });

  it("passes a compliant password", () => {
    expect(passwordPasses("Sunset-Ridge-42")).toBe(true);
    expect(firstUnmetRule("Sunset-Ridge-42")).toBeNull();
  });

  it("flags each rule cleanly and in order", () => {
    expect(firstUnmetRule("short")).toBe("Use at least 8 characters.");
    expect(firstUnmetRule("alllowercase1!")).toBe("Add an uppercase letter.");
    expect(firstUnmetRule("ALLUPPERCASE1!")).toBe("Add a lowercase letter.");
    expect(firstUnmetRule("NoDigitsHere!!")).toBe("Add a number.");
    expect(firstUnmetRule("NoSymbols12345")).toBe("Add a symbol, like ! @ # ?.");
    expect(firstUnmetRule(`${"Aa1!".repeat(40)}`)).toBe("Use at most 128 characters.");
  });

  it("checklist reports every rule with live ok flags", () => {
    const items = passwordChecklist("abc");
    expect(items).toHaveLength(6);
    const byId = Object.fromEntries(items.map((i) => [i.id, i.ok]));
    expect(byId).toEqual({
      length: false, // 3 chars
      upper: false,
      lower: true, // abc has lowercase
      digit: false,
      symbol: false,
      max: true,
    });
    expect(items[0]).toEqual({ id: "length", label: "At least 8 characters", ok: false });
  });
});

describe("friendlyAuthError  -  hides raw provider messages", () => {
  it("maps the live GoTrue 4-class policy message (proven 2026-10-01)", () => {
    const raw =
      "Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyz, ABCDEFGHIJKLMNOPQRSTUVWXYZ, 0123456789, !@#$%^&*()_+-=[]{};'\:\"|<>?,./`~.";
    const friendly = friendlyAuthError(raw);
    expect(friendly).toBe(
      "Use at least 8 characters with an uppercase letter, a lowercase letter, a number, and a symbol."
    );
    expect(friendly).not.toMatch(/[A-Za-z]{10,},/); // no alphabet-soup dumps
  });

  it("maps length errors both ways round", () => {
    expect(friendlyAuthError("Password should be at least 6 characters.")).toBe("Use at least 8 characters.");
    expect(friendlyAuthError("Password must be at most 128 characters.")).toBe("Use at most 128 characters.");
  });

  it("maps reuse/breach errors", () => {
    expect(friendlyAuthError("Password has been used before.")).toContain("used this password before");
  });

  it("returns null for unrelated errors so callers keep their fallback", () => {
    expect(friendlyAuthError("Invalid login credentials")).toBeNull();
    expect(friendlyAuthError("User already registered")).toBeNull();
  });
});
