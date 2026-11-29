import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Telemetry = typeof import("./admin-telemetry");

async function freshModule(): Promise<Telemetry> {
  vi.resetModules();
  return import("./admin-telemetry");
}

function bodyOf(blob: unknown): Promise<string> {
  return (blob as Blob).text();
}

describe("reportAdminError", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("beacons the failure with kind, context and message", async () => {
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal("navigator", { ...navigator, sendBeacon });
    const { reportAdminError } = await freshModule();

    reportAdminError(new Error("load failed"), "analytics", "action");

    expect(sendBeacon).toHaveBeenCalledTimes(1);
    const [url, blob] = sendBeacon.mock.calls[0] as unknown as [string, Blob];
    expect(url).toBe("/api/security-events");
    await expect(bodyOf(blob)).resolves.toContain('"context":"analytics"');
    await expect(bodyOf(blob)).resolves.toContain('"kind":"action"');
    await expect(bodyOf(blob)).resolves.toContain('"message":"load failed"');
  });

  it("keeps the console line even when the beacon is accepted", async () => {
    vi.stubGlobal("navigator", { ...navigator, sendBeacon: vi.fn(() => true) });
    const { reportAdminError } = await freshModule();

    reportAdminError("plain string failure", "dashboard");

    expect(console.error).toHaveBeenCalledWith("[admin:dashboard]", "plain string failure");
  });

  it("collapses repeats of the same failure inside the dedupe window", async () => {
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal("navigator", { ...navigator, sendBeacon });
    const { reportAdminError } = await freshModule();

    reportAdminError(new Error("same"), "videos");
    reportAdminError(new Error("same"), "videos");
    reportAdminError(new Error("different"), "videos");

    expect(sendBeacon).toHaveBeenCalledTimes(2);
  });

  it("falls back to keepalive fetch when the beacon is refused", async () => {
    vi.stubGlobal("navigator", { ...navigator, sendBeacon: vi.fn(() => false) });
    const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 202 })));
    vi.stubGlobal("fetch", fetchMock);
    const { reportAdminError } = await freshModule();

    reportAdminError(new Error("refused"), "catalog");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/security-events");
    expect(init).toMatchObject({ method: "POST", keepalive: true });
  });

  it("never sends a request where there is no window", async () => {
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal("navigator", { ...navigator, sendBeacon });
    vi.stubGlobal("window", undefined);
    const { reportAdminError } = await freshModule();

    reportAdminError(new Error("server side"), "panel");

    expect(sendBeacon).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledTimes(1);
  });
});
