import { expect, test } from "@playwright/test";
import { loginAsFreshUser } from "./helpers";

test.describe("Legal decision history", () => {
  test("grant then withdraw appears in the history ledger", async ({ context }) => {
    await loginAsFreshUser(context);

    const grant = await context.request.post("/api/legal/consent", {
      data: { purpose: "ANALYTICS", action: "grant" },
    });
    expect(grant.status()).toBe(200);
    const withdraw = await context.request.post("/api/legal/consent", {
      data: { purpose: "ANALYTICS", action: "withdraw" },
    });
    expect(withdraw.status()).toBe(200);

    const res = await context.request.get("/api/legal/history?limit=100");
    expect(res.status()).toBe(200);
    const json = await res.json();
    const consents = (json.history ?? []).filter(
      (h: { type: string; purpose: string }) => h.type === "consent" && h.purpose === "ANALYTICS"
    );
    const statuses = consents.map((h: { status: string }) => h.status);
    expect(statuses).toContain("GRANTED");
    expect(statuses).toContain("WITHDRAWN");
  });
});
