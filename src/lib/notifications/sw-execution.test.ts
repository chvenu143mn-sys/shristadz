/**
 * Execute the REAL public/sw.js, not a mirror of it.
 *
 * sw-routes.test.ts is honest that it "mirrors the matching rule" and parses the
 * ALLOWED_ROUTES array. What it cannot do - and says so - is run isAllowedUrl
 * itself. That leaves the whole host branch unexecuted: the www/apex
 * normalisation (the fix for defect A), the protocol check, the "//evil.com"
 * protocol-relative case, and the try/catch. It is the FINAL gate on where a
 * notification navigates, so an unexecuted bug here is a silent mis-navigation
 * with a valid fallback page.
 *
 * sw.js is a classic script, not a module, so it cannot be imported. It can be
 * evaluated: wrap the source in a function that takes a `self` stub, run it, and
 * return the internals. The source is used verbatim.
 *
 * Run: npx vitest run src/lib/notifications/sw-execution.test.ts
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SW_PATH = resolve(process.cwd(), "public/sw.js");

type SwInternals = {
  isAllowedUrl: (url: string) => boolean;
  ALLOWED_ROUTES: string[];
};

/**
 * Loads sw.js against a stub `self` and returns the pieces under test.
 * Everything the script touches at load time is stubbed: addEventListener,
 * location.origin/hostname, caches, skipWaiting. No network, no browser.
 */
function loadServiceWorker(workerHostname: string): SwInternals {
  const source = readFileSync(SW_PATH, "utf8");
  const origin = `https://${workerHostname}`;

  const selfStub = {
    location: {
      origin,
      hostname: workerHostname,
      href: `${origin}/`,
      protocol: "https:",
    },
    addEventListener: () => {},
    skipWaiting: () => Promise.resolve(),
    clients: { claim: () => Promise.resolve(), matchAll: () => Promise.resolve([]) },
    registration: { showNotification: () => Promise.resolve() },
    caches: {},
    navigator: {},
    fetch: () => Promise.resolve(new Response()),
  };

  // The script's top-level statements run here; addEventListener is a no-op, so
  // the handlers are never registered. Return the internals for direct calls.
  const factory = new Function(
    "self",
    `${source}\n;return { isAllowedUrl, ALLOWED_ROUTES };`
  );
  return factory(selfStub) as SwInternals;
}

describe("public/sw.js isAllowedUrl is executed, not mirrored", () => {
  const apex = loadServiceWorker("getnayi.com");
  const www = loadServiceWorker("www.getnayi.com");

  it("loads the real service worker and exposes a callable isAllowedUrl", () => {
    expect(typeof apex.isAllowedUrl).toBe("function");
    expect(apex.ALLOWED_ROUTES.length).toBeGreaterThan(10);
  });

  describe("defect A: apex and www are the same site", () => {
    it("accepts a www URL from an apex-registered worker", () => {
      // This is the exact regression. The old compare was
      // `parsed.origin !== self.location.origin`, which rejected this and
      // silently redirected every tap to /activity.
      expect(apex.isAllowedUrl("https://www.getnayi.com/video/abc")).toBe(true);
    });

    it("accepts an apex URL from a www-registered worker", () => {
      expect(www.isAllowedUrl("https://getnayi.com/video/abc")).toBe(true);
    });

    it("accepts a mixed-case host (lowercased by URL parsing before sw.js sees it)", () => {
      // Honest label: WHATWG URL parsing already lowercases the hostname, so
      // `parsed.hostname` is always lowercase by the time sw.js compares it.
      // The `.toLowerCase()` in normalize() is therefore defensive, not load
      // bearing. This asserts the navigable OUTCOME (mixed-case pushes work),
      // not that sw.js performs the lowercasing - mutation E, which removes the
      // www strip, is what proves the comparison itself is exercised.
      expect(new URL("https://WWW.Getnayi.COM/x").hostname).toBe("www.getnayi.com");
      expect(apex.isAllowedUrl("https://WWW.Getnayi.COM/video/abc")).toBe(true);
    });
  });

  describe("the normalisation must not be over-permissive (lookalikes)", () => {
    const rejected = [
      "https://getnayi.com.evil.com/video/abc",
      "https://evilgetnayi.com/video/abc",
      "https://www.getnayi.com.evil.com/video/abc",
      "https://notgetnayi.com/video/abc",
      "https://getnayi.com.co/video/abc",
    ];

    it.each(rejected)("rejects %s", (url) => {
      expect(apex.isAllowedUrl(url)).toBe(false);
    });

    it("rejects a prefix-only host match even when the path is allowed", () => {
      // Guards the boundary in the normaliser: stripping "www." must not turn
      // this into a suffix/substring match.
      expect(apex.isAllowedUrl("https://getnayi.community/video/abc")).toBe(false);
    });
  });

  describe("protocol and shape", () => {
    it("rejects a non-http(s) protocol", () => {
      expect(apex.isAllowedUrl("ftp://getnayi.com/video/abc")).toBe(false);
      expect(apex.isAllowedUrl("javascript:alert(1)")).toBe(false);
    });

    it("rejects a protocol-relative URL that resolves cross-host", () => {
      expect(apex.isAllowedUrl("//evil.com/video/abc")).toBe(false);
    });

    it("accepts a relative path, resolved against the worker origin", () => {
      expect(apex.isAllowedUrl("/video/abc")).toBe(true);
    });

    it("returns false rather than throwing on an unparseable value", () => {
      expect(() => apex.isAllowedUrl("http://[")).not.toThrow();
      expect(apex.isAllowedUrl("http://[")).toBe(false);
    });
  });

  describe("the route boundary rule ('/' is exact, others are prefixes)", () => {
    it("matches '/' exactly and nothing longer", () => {
      expect(apex.isAllowedUrl("/")).toBe(true);
      expect(apex.isAllowedUrl("/some-unlisted-page")).toBe(false);
    });

    it("refuses a lookalike that shares a prefix without the boundary", () => {
      // /video/ is an allowlisted prefix; /video-evil must not match it. The
      // trailing slash in the entry is what enforces this.
      expect(apex.isAllowedUrl("/video-evil")).toBe(false);
      expect(apex.isAllowedUrl("/video-")).toBe(false);
      expect(apex.isAllowedUrl("/video/x")).toBe(true);
    });

    it("does not allow the non-existent /notifications route", () => {
      expect(apex.isAllowedUrl("/notifications")).toBe(false);
      expect(apex.isAllowedUrl("/alerts")).toBe(true);
    });
  });

  describe("the parsed array and the executed function agree", () => {
    it("agrees with the ALLOWED_ROUTES the script itself exposes", () => {
      // sw-routes.test.ts parses the array out of the source text. This asserts
      // the array the running script actually holds is the same list, so the two
      // gates cannot drift apart.
      for (const route of apex.ALLOWED_ROUTES) {
        const probe = route === "/" ? "/" : `${route}probe`;
        expect(apex.isAllowedUrl(probe)).toBe(true);
      }
    });
  });
});
