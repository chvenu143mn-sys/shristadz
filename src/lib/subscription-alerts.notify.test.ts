import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  claimed: true as boolean | null,
  claimError: null as { message: string } | null,
  claimArgs: null as Record<string, unknown> | null,
  emailCalls: [] as Array<{ to: string; subject: string }>,
  emailOk: true,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      throw new Error(`unexpected table read (${table})  -  tests pass input.user`);
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      if (fn !== "claim_subscription_alert") throw new Error(`unexpected rpc ${fn}`);
      mocks.claimArgs = args;
      return { data: mocks.claimed, error: mocks.claimError };
    },
  }),
}));

vi.mock("@/lib/email", () => ({
  sendEmail: async (input: { to: string; subject: string; html: string }) => {
    mocks.emailCalls.push({ to: input.to, subject: input.subject });
    return { ok: mocks.emailOk };
  },
}));

import { notifySubscriptionEvent } from "./subscription-alerts";

const user = {
  email: "alert-test@example.com",
  plan: "PRO",
  planStatus: "ACTIVE",
  planRenewsAt: "2026-10-05T10:00:00.000Z",
};

beforeEach(() => {
  mocks.claimed = true;
  mocks.claimError = null;
  mocks.claimArgs = null;
  mocks.emailCalls = [];
  mocks.emailOk = true;
});

describe("notifySubscriptionEvent  -  atomic claim (duplicate-email fix)", () => {
  it("emails only after winning the claim, with the rolling 24h payment window", async () => {
    const before = Date.now();
    const res = await notifySubscriptionEvent({ userId: "u1", kind: "payment_success", user });

    expect(res).toEqual({ notified: true, emailed: true });
    expect(mocks.emailCalls).toHaveLength(1);
    expect(mocks.emailCalls[0].subject).toContain("Getnayi payment");

    const args = mocks.claimArgs!;
    expect(args.p_user_id).toBe("u1");
    expect(args.p_kind).toBe("payment_success");
    expect(args.p_title).toBe("Payment successful");
    expect((args.p_data as { kind: string }).kind).toBe("payment_success");
    const windowMs = Date.parse(args.p_window_start as string);
    expect(before - windowMs).toBeGreaterThan(23 * 3600_000);
    expect(before - windowMs).toBeLessThanOrEqual(24 * 3600_000);
  });

  it("skips silently when the claim loses the race (another caller inserted first)", async () => {
    mocks.claimed = false;

    const res = await notifySubscriptionEvent({ userId: "u1", kind: "payment_success", user });

    expect(res).toEqual({ notified: false, emailed: false, skipped: "duplicate" });
    expect(mocks.emailCalls).toHaveLength(0);
  });

  it("surfaces claim errors without emailing", async () => {
    mocks.claimError = { message: "lock timeout" };

    const res = await notifySubscriptionEvent({ userId: "u1", kind: "cancelled", user });

    expect(res).toEqual({ notified: false, emailed: false, error: "lock timeout" });
    expect(mocks.emailCalls).toHaveLength(0);
  });

  it("still claims expiring alerts outside the 7/3/1 email ladder (in-app only)", async () => {
    const res = await notifySubscriptionEvent({ userId: "u1", kind: "expiring", daysLeft: 2, user });

    expect(res).toEqual({ notified: true, emailed: false });
    expect(mocks.claimArgs!.p_kind).toBe("expiring");
    expect(mocks.emailCalls).toHaveLength(0);
  });

  it("claims but skips the email when the account has no address", async () => {
    const res = await notifySubscriptionEvent({
      userId: "u1",
      kind: "cancelled",
      user: { ...user, email: null },
    });

    expect(res).toEqual({ notified: true, emailed: false, skipped: "no_email" });
    expect(mocks.claimed).toBe(true);
    expect(mocks.emailCalls).toHaveLength(0);
  });

  it("reports email transport failure while keeping the claim", async () => {
    mocks.emailOk = false;

    const res = await notifySubscriptionEvent({ userId: "u1", kind: "payment_success", user });

    expect(res.notified).toBe(true);
    expect(res.emailed).toBe(false);
  });
});
