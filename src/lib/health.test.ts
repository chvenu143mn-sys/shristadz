import { describe, expect, it, vi } from "vitest";
import { checkLive, checkReadiness } from "./health";

describe("health checks", () => {
  it("keeps liveness process-local", async () => {
    await expect(checkLive()).resolves.toEqual({ ok: true, uptimeSeconds: expect.any(Number) });
  });

  it("reports ready when DB ping succeeds", async () => {
    const ping = vi.fn().mockResolvedValue({ error: null });
    await expect(checkReadiness({ ping })).resolves.toMatchObject({ ok: true, checks: { db: { ok: true } } });
  });

  it("reports not ready when DB ping fails", async () => {
    const ping = vi.fn().mockResolvedValue({ error: { message: "boom" } });
    await expect(checkReadiness({ ping })).resolves.toMatchObject({ ok: false, checks: { db: { ok: false } } });
  });

  it("reports not ready when DB ping throws", async () => {
    const ping = vi.fn().mockRejectedValue(new Error("connection lost"));
    await expect(checkReadiness({ ping })).resolves.toMatchObject({ ok: false, checks: { db: { ok: false } } });
  });
});
