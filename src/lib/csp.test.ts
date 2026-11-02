/**
 * The browser connect-src allowlist (SEC-017)  -  and the Razorpay checkout
 * telemetry host that was missing from it (BUG-003, 2026-11-01 billing QA).
 *
 * `buildCsp` used to live only inside src/middleware.ts, where nothing could
 * test the string it produced: Razorpay's risk-signal channel
 * (`lumberjack.razorpay.com`) was absent, so opening the checkout modal logged
 * a CSP violation for `/v1/track` on every attempt. The policy now lives here
 * so it can be asserted directly, and the wiring test keeps the middleware from
 * quietly growing a second copy of its own.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { buildCsp, connectSrc } from "./csp";

const RAZORPAY_TELEMETRY = "https://lumberjack.razorpay.com";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("connectSrc", () => {
  it("lets the Razorpay checkout reach its API and its telemetry channel (BUG-003)", () => {
    const src = connectSrc(false);

    expect(src).toContain("https://api.razorpay.com");
    // checkout.js posts risk signals and logs here; blocking it silently
    // degrades Razorpay's fraud scoring for every checkout attempt.
    expect(src).toContain(RAZORPAY_TELEMETRY);
  });

  // The reason connect-src is an allowlist at all: the old `https:` wildcard let
  // any script that survived script-src exfiltrate session state anywhere.
  it("never widens to a scheme wildcard", () => {
    const hosts = connectSrc(false).replace("connect-src ", "").split(" ");

    expect(hosts).toContain("'self'");
    expect(hosts).not.toContain("https:");
    expect(hosts.filter((h) => h.includes("*")).every((h) => /\.(supabase\.co|b-cdn\.net|bunnycdn\.com|clarity\.ms|posthog\.com|razorpay\.com)$/.test(h))).toBe(true);
  });

  it("keeps the Supabase entries resolvable when the env is unset (fail closed)", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");

    const src = connectSrc(false);

    expect(src).toContain("https://*.supabase.co");
    expect(src).toContain("wss://*.supabase.co");
  });
});

describe("buildCsp", () => {
  it("ships the Razorpay hosts inside the connect-src directive", () => {
    const csp = buildCsp("nonce123", "https://getnayi.com/api/csp-report");
    const connect = csp.split("; ").find((d) => d.startsWith("connect-src"));

    expect(connect).toBeDefined();
    expect(connect).toContain("https://api.razorpay.com");
    expect(connect).toContain(RAZORPAY_TELEMETRY);
  });

  it("still locks the rest of the policy down", () => {
    const csp = buildCsp("nonce123", "https://getnayi.com/api/csp-report", false);

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toContain("script-src 'self' 'nonce-nonce123' 'strict-dynamic'");
  });

  it("relaxes framing only for auth callback routes", () => {
    expect(buildCsp("n", "u", true)).toContain("frame-ancestors *");
    expect(buildCsp("n", "u", false)).toContain("frame-ancestors 'self'");
  });
});

// Wiring guard, in the spirit of src/lib/middleware-jwt-wiring.test.ts: a unit
// test on this module proves nothing if the middleware keeps its own copy of
// the policy and stops importing this one.
describe("middleware wiring", () => {
  const MIDDLEWARE = resolve(process.cwd(), "src", "middleware.ts");

  it("builds its CSP from this module instead of a second local copy", () => {
    expect(existsSync(MIDDLEWARE)).toBe(true);
    const source = readFileSync(MIDDLEWARE, "utf8");

    expect(source).toContain('from "@/lib/csp"');
    expect(source).toContain("buildCsp(");
    // No local re-implementation of the directive builder may come back.
    expect(source).not.toMatch(/function\s+buildCsp\s*\(/);
    expect(source).not.toMatch(/function\s+connectSrc\s*\(/);
  });
});
