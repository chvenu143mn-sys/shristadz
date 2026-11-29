import { afterEach, describe, expect, it, vi } from "vitest";
import { routeAlert } from "./alert-routing";

afterEach(() => vi.unstubAllGlobals());

describe("routeAlert", () => {
  it("is inert when routing is disabled", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(routeAlert({ severity: "critical", summary: "down" }, {})).resolves.toEqual({ sent: false, reason: "disabled" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("is inert when no webhook is configured", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(routeAlert({ severity: "critical", summary: "down" }, { ALERT_ROUTING_ENABLED: "1" })).resolves.toEqual({ sent: false, reason: "no-webhook" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts to configured webhooks", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const result = await routeAlert(
      { severity: "critical", summary: "down" },
      { ALERT_ROUTING_ENABLED: "1", ALERT_WEBHOOK_URL: "https://example.test/app", ALERT_PHONE_WEBHOOK_URL: "https://example.test/phone" },
    );
    expect(result).toEqual({ sent: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not page for warnings and reports delivery failure", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false });
    vi.stubGlobal("fetch", fetchMock);
    await expect(routeAlert(
      { severity: "warning", summary: "degraded" },
      { ALERT_ROUTING_ENABLED: "1", ALERT_WEBHOOK_URL: "https://example.test/app", ALERT_PHONE_WEBHOOK_URL: "https://example.test/phone" },
    )).resolves.toEqual({ sent: false, reason: "delivery-failed" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports delivery failure when the phone destination fails for a critical alert", async () => {
    const fetchMock = vi.fn(async (url: string) => ({ ok: url === "https://example.test/app" }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(routeAlert(
      { severity: "critical", summary: "down" },
      { ALERT_ROUTING_ENABLED: "1", ALERT_WEBHOOK_URL: "https://example.test/app", ALERT_PHONE_WEBHOOK_URL: "https://example.test/phone" },
    )).resolves.toEqual({ sent: false, reason: "delivery-failed" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("reports delivery failure when a webhook times out", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(routeAlert(
      { severity: "critical", summary: "down" },
      { ALERT_ROUTING_ENABLED: "1", ALERT_WEBHOOK_URL: "https://example.test/app" },
    )).resolves.toEqual({ sent: false, reason: "delivery-failed" });
  });

  it("deduplicates identical webhook destinations", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    await expect(routeAlert(
      { severity: "critical", summary: "down" },
      { ALERT_ROUTING_ENABLED: "1", ALERT_WEBHOOK_URL: "https://example.test/same", ALERT_PHONE_WEBHOOK_URL: "https://example.test/same" },
    )).resolves.toEqual({ sent: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
