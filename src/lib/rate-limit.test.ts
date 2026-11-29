import { describe, expect, it } from "vitest";
import { rateLimitForCaller } from "./rate-limit";

/**
 * `rateLimitForCaller` is the handler-level twin of the middleware's route
 * policy: it must keep BOTH the shared-IP backstop and a per-account bucket.
 * Dropping either one re-opens a real hole, and both holes are silent — a
 * route keeps answering 200 while the limiter counts the wrong thing.
 *
 * Each case uses its own key prefix because the in-memory store lives for the
 * whole test file and would otherwise carry counts between cases.
 */

function requestFrom(ip: string): Request {
  return new Request("http://localhost/api/test", { headers: { "x-real-ip": ip } });
}

describe("rateLimitForCaller", () => {
  it("admits a caller under both limits", async () => {
    const verdict = await rateLimitForCaller(
      requestFrom("10.1.0.1"),
      "rlc-under",
      { limit: 2, windowMs: 60_000 },
      "user-under"
    );
    expect(verdict.ok).toBe(true);
  });

  it("counts one account across every IP it uses", async () => {
    const spec = { limit: 2, windowMs: 60_000 };
    const prefix = "rlc-account";
    const first = await rateLimitForCaller(requestFrom("10.2.0.1"), prefix, spec, "user-roamer");
    const second = await rateLimitForCaller(requestFrom("10.2.0.1"), prefix, spec, "user-roamer");
    // Same account, brand-new IP: only the account bucket can still trip.
    const third = await rateLimitForCaller(requestFrom("10.2.0.9"), prefix, spec, "user-roamer");
    expect([first.ok, second.ok]).toEqual([true, true]);
    expect(third.ok).toBe(false);
  });

  it("keeps the shared-IP ceiling for distinct accounts", async () => {
    const spec = { limit: 2, windowMs: 60_000 };
    const prefix = "rlc-ip";
    const first = await rateLimitForCaller(requestFrom("10.3.0.1"), prefix, spec, "user-a");
    const second = await rateLimitForCaller(requestFrom("10.3.0.1"), prefix, spec, "user-b");
    const third = await rateLimitForCaller(requestFrom("10.3.0.1"), prefix, spec, "user-c");
    expect([first.ok, second.ok]).toEqual([true, true]);
    expect(third.ok).toBe(false);
  });

  it("falls back to the IP bucket alone for a guest", async () => {
    const spec = { limit: 1, windowMs: 60_000 };
    const prefix = "rlc-guest";
    const first = await rateLimitForCaller(requestFrom("10.4.0.1"), prefix, spec);
    const second = await rateLimitForCaller(requestFrom("10.4.0.1"), prefix, spec, null);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
  });
});
