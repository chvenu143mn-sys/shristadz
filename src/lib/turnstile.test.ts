import { afterEach, describe, expect, it, vi } from "vitest";
import { turnstileBlockedReason, turnstileEnforced, verifyTurnstileToken } from "./turnstile";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("turnstile enforcement", () => {
  it("passes through when unset and unenforced", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    vi.stubEnv("TURNSTILE_ENFORCE", "");
    expect(turnstileEnforced()).toBe(false);
    expect(await verifyTurnstileToken(null)).toBe(true);
  });

  it("fails closed when enforced without a secret", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    vi.stubEnv("TURNSTILE_ENFORCE", "1");
    expect(turnstileEnforced()).toBe(true);
    expect(await verifyTurnstileToken("anything")).toBe(false);
    expect(turnstileBlockedReason(null)).toBe("misconfigured");
  });

  it("rejects a missing token when configured", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site");
    vi.stubEnv("TURNSTILE_ENFORCE", "1");
    expect(turnstileBlockedReason(null)).toBe("missing");
    expect(await verifyTurnstileToken(null)).toBe(false);
  });

  it("accepts a successful siteverify response", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
    vi.stubEnv("TURNSTILE_ENFORCE", "1");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ json: async () => ({ success: true }) })
    );
    expect(await verifyTurnstileToken("token")).toBe(true);
  });

  it("rejects a failed siteverify response", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
    vi.stubEnv("TURNSTILE_ENFORCE", "1");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ json: async () => ({ success: false }) })
    );
    expect(await verifyTurnstileToken("bad")).toBe(false);
  });
});
