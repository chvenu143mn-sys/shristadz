import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";

// PERF-022 guard. `product-url.shared.ts` is the only half of the product-link
// helper set that a `"use client"` module may import, because it must stay free
// of `tldts` (123.5 KB minified) and of any import back into `product-url.ts`
//  -  either would put the public-suffix trie back in the client bundle.
const LIB = path.resolve(process.cwd(), "src", "lib");
const SHARED = path.join(LIB, "product-url.shared.ts");
const SERVER = path.join(LIB, "product-url.ts");

describe("product-url client/server split", () => {
  const shared = fs.readFileSync(SHARED, "utf8");
  const server = fs.readFileSync(SERVER, "utf8");

  it("the client-safe module imports nothing", () => {
    const specs = [...shared.matchAll(/from\s*["']([^"']+)["']/g)].map((m) => m[1]);
    expect(specs).toEqual([]);
  });

  it("the client-safe module never reaches tldts", () => {
    // Strip comments first: the module's header documents *why* it must avoid
    // `tldts`, and that prose must not trip a guard about the client bundle.
    const code = shared
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    expect(code).not.toMatch(/tldts/);
  });

  it("the client-safe module does not import back into the server module", () => {
    expect(shared).not.toMatch(/product-url["']/);
  });

  it("the server module re-exports the client-safe helpers from one definition", () => {
    expect(server).toMatch(/from\s*["']\.\/product-url\.shared["']/);
  });

  it("no parse-dependent helper leaked into the client-safe module", () => {
    for (const fn of ["isKnownMarketplace", "isAllowedProductUrl", "destinationDomain", "parseStore"]) {
      expect(shared).not.toMatch(new RegExp(`export function ${fn}\\b`));
    }
  });
});