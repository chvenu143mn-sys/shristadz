/**
 * Drift gate for the third allowlist.
 *
 * There are three copies of the "which routes may a notification open" list:
 *
 *   1. src/lib/notifications/routes.ts        (canonical — validates + builds)
 *   2. supabase/functions/send-push/urls.ts   (edge mirror — covered by edge-mirror.test.ts)
 *   3. public/sw.js ALLOWED_ROUTES            (the FINAL gate — nothing covered it)
 *
 * (3) is the one that actually decides where the user lands: the service worker
 * re-validates the URL at both push and click time and falls back to /activity
 * when it is not allowed. So if a route is added to the registry but forgotten
 * in sw.js, the notification opens the generic activity feed instead of its
 * target — exactly the silent-failure class this work is fixing, reintroduced
 * through a third door.
 *
 * sw.js is a plain script, not a module, so it cannot be imported. It IS
 * parsed here: the array literal is extracted and re-validated against the
 * registry. The test also asserts the service worker still uses the boundary
 * rule these checks assume, so a change to its matching semantics fails loudly
 * instead of silently invalidating this test.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { ALLOWED_ROUTE_PREFIXES } from "./routes";

// Resolved from the project root, which is vitest's working directory. Using
// import.meta.url here is unreliable: it is not always a file: URL depending on
// how the runner loads the module.
const SW_PATH = resolve(process.cwd(), "public/sw.js");

function readServiceWorker(): string {
  return readFileSync(SW_PATH, "utf8");
}

function extractAllowedRoutes(source: string): string[] {
  const match = source.match(/const ALLOWED_ROUTES = \[([\s\S]*?)\];/);
  if (!match) throw new Error("public/sw.js: ALLOWED_ROUTES array not found");
  return Array.from(match[1].matchAll(/"([^"]+)"/g)).map((m) => m[1]);
}

/**
 * Mirrors the matching rule in sw.js isAllowedUrl():
 *   r === "/" ? pathname === "/" : pathname.startsWith(r)
 */
function swAllows(pathname: string, allowed: readonly string[]): boolean {
  return allowed.some((r) => (r === "/" ? pathname === "/" : pathname.startsWith(r)));
}

describe("public/sw.js ALLOWED_ROUTES", () => {
  const source = readServiceWorker();
  const allowed = extractAllowedRoutes(source);

  it("parses as a non-empty string array", () => {
    expect(allowed.length).toBeGreaterThan(10);
    expect(allowed).toContain("/activity");
    expect(allowed).toContain("/video/");
  });

  it("still uses the boundary rule this test assumes", () => {
    // If the service worker stops exact-matching "/" or stops using startsWith,
    // swAllows() above no longer models it and the coverage checks below would
    // be meaningless. Fail here instead of passing vacuously.
    expect(source).toContain('r === "/" ? parsed.pathname === "/" : parsed.pathname.startsWith(r)');
  });

  it("allows every route the registry can emit", () => {
    const uncovered: string[] = [];

    for (const prefix of ALLOWED_ROUTE_PREFIXES) {
      // A representative path the registry would build under this prefix.
      const probe = prefix.endsWith("/") ? `${prefix}probe` : prefix;
      if (!swAllows(probe, allowed)) uncovered.push(prefix);
    }

    expect(uncovered).toEqual([]);
  });

  it("allows the multi-segment routes the registry actually emits", () => {
    // Regression for a real gap: /pricing was in the registry but missing from
    // sw.js, so such a notification silently opened /activity. Check the exact
    // literals buildNotificationRoute returns rather than assuming every prefix
    // is a parent of sub-paths.
    const EMITTED = [
      "/activity",
      "/settings",
      "/settings/billing",
      "/settings/security",
      "/legal/privacy",
    ];
    const uncovered = EMITTED.filter((p) => !swAllows(p, allowed));
    expect(uncovered).toEqual([]);
  });

  it("does not allow the lookalike these boundaries exist to stop", () => {
    // Sanity that the extracted list is genuinely restrictive.
    expect(swAllows("/video-evil", allowed)).toBe(false);
    expect(swAllows("/not-a-real-route", allowed)).toBe(false);
  });

  it("does not reference the non-existent /notifications route", () => {
    // The notification centre is /activity; /alerts is kept only as a
    // redirect alias for older push payloads. /notifications has no page.
    expect(allowed).not.toContain("/notifications");
    expect(allowed).toContain("/alerts");
  });
});
