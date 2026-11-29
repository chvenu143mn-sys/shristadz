import { describe, expect, it } from "vitest";
import { getPublicStatus } from "./status";

describe("getPublicStatus", () => {
  it("is operational when ready", async () => {
    const result = await getPublicStatus({ ready: async () => ({ ok: true, checks: {} }) });
    expect(result.status).toBe("operational");
    expect(result.generatedAt).toEqual(expect.any(String));
  });

  it("is degraded when not ready or maintenance", async () => {
    await expect(getPublicStatus({ ready: async () => ({ ok: false, checks: {} }) })).resolves.toMatchObject({ status: "degraded" });
    await expect(getPublicStatus({ ready: async () => ({ ok: true, checks: {} }), maintenance: true })).resolves.toMatchObject({ status: "degraded" });
  });

  it("does not expose dependency details", async () => {
    const result = await getPublicStatus({ ready: async () => ({ ok: true, checks: { db: { ok: true, detail: "secret" } } }) });
    expect(Object.keys(result).sort()).toEqual(["generatedAt", "status"]);
  });
});
