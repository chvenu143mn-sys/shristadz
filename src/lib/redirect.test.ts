import { describe, expect, it } from "vitest";

import { isSafeRedirectPath } from "./redirect";

// `isSafeRedirectPath` is the single boundary every `?redirect=` consumer trusts:
// LoginForm, the MFA page, the auth callback, mfa-actions and postAuthDestination
// all fall back to "/feed" when it returns false. It had no test of its own  - 
// only indirect coverage through flow/state.test.ts  -  so a future edit could
// have loosened it without any suite turning red.
//
// Each hostile case below is a real browser-normalisation trick, not a
// hypothetical. Chrome treats "/\evil.example" and "/\evil.example" as
// protocol-relative, so a guard that only rejected "//" would still ship an
// open redirect after login.
describe("isSafeRedirectPath", () => {
  it("allows ordinary in-app destinations, including query strings", () => {
    for (const path of [
      "/feed",
      "/settings",
      "/settings/billing",
      "/settings/billing?intent=creator",
      "/login/mfa",
      "/u/some-user",
      "/video/abc-123?tab=comments#top",
    ]) {
      expect(isSafeRedirectPath(path), path).toBe(true);
    }
  });

  it("blocks protocol-relative URLs", () => {
    expect(isSafeRedirectPath("//evil.example")).toBe(false);
    expect(isSafeRedirectPath("//evil.example/settings")).toBe(false);
    expect(isSafeRedirectPath("//")).toBe(false);
  });

  it("blocks backslash forms browsers normalise to protocol-relative", () => {
    // "/\evil.example" -> //evil.example in Chrome, Firefox and Safari.
    expect(isSafeRedirectPath("/\\evil.example")).toBe(false);
    expect(isSafeRedirectPath("/\\/evil.example")).toBe(false);
    expect(isSafeRedirectPath("/a/\\..\\..\\evil.example")).toBe(false);
  });

  it("blocks absolute and scheme-relative destinations", () => {
    expect(isSafeRedirectPath("https://evil.example")).toBe(false);
    expect(isSafeRedirectPath("http://evil.example")).toBe(false);
    expect(isSafeRedirectPath("javascript:alert(1)")).toBe(false);
    expect(isSafeRedirectPath("data:text/html,<script>alert(1)</script>")).toBe(false);
  });

  it("blocks hostnames with no leading slash", () => {
    expect(isSafeRedirectPath("evil.example")).toBe(false);
    expect(isSafeRedirectPath("evil.example/settings")).toBe(false);
  });

  it("blocks userinfo tricks that survive a naive same-origin check", () => {
    expect(isSafeRedirectPath("evil.example/@home")).toBe(false);
    expect(isSafeRedirectPath("/@evil")).toBe(false);
    expect(isSafeRedirectPath("//evil.example@getnayi.com")).toBe(false);
    expect(isSafeRedirectPath("/\\evil.example@getnayi.com")).toBe(false);
  });

  it("fails CLOSED on non-string input rather than throwing", () => {
    // Every current caller coerces before calling, so this is defensive. It
    // still matters: a TypeError here would surface as a 500 on a hostile
    // ?redirect= instead of the harmless "/feed" fall back.
    expect(isSafeRedirectPath("")).toBe(false);
    expect(isSafeRedirectPath(undefined as unknown as string)).toBe(false);
    expect(isSafeRedirectPath(null as unknown as string)).toBe(false);
    expect(isSafeRedirectPath(42 as unknown as string)).toBe(false);
    expect(isSafeRedirectPath({} as unknown as string)).toBe(false);
  });
});