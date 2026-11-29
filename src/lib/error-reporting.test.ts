import { describe, expect, it, vi } from "vitest";
import { reportClientError } from "./error-reporting";

describe("reportClientError", () => {
  it("is inert when error reporting is disabled", async () => {
    await expect(reportClientError({ message: "boom" }, undefined, {})).resolves.toEqual({ reported: false, reason: "disabled" });
  });

  it("is inert when alert routing is disabled", async () => {
    const routeAlert = vi.fn().mockResolvedValue({ sent: true });
    await expect(reportClientError({ message: "boom" }, "rid-1", {
      ERROR_REPORTING_ENABLED: "1",
      ERROR_REPORTING_WEBHOOK_URL: "https://example.test/errors",
      routeAlert,
    })).resolves.toEqual({ reported: false, reason: "disabled" });
    expect(routeAlert).not.toHaveBeenCalled();
  });

  it("routes enabled reports with the request id", async () => {
    const routeAlert = vi.fn().mockResolvedValue({ sent: true });
    const result = await reportClientError({ message: "boom", url: "/feed" }, "rid-1", {
      ERROR_REPORTING_ENABLED: "1",
      ALERT_ROUTING_ENABLED: "1",
      ERROR_REPORTING_WEBHOOK_URL: "https://example.test/errors",
      routeAlert,
    });
    expect(result).toEqual({ reported: true });
    expect(routeAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: "warning",
        summary: "boom",
        details: expect.objectContaining({ requestId: "rid-1", url: "/feed" }),
      }),
      expect.objectContaining({ ALERT_WEBHOOK_URL: "https://example.test/errors" }),
    );
  });
});
