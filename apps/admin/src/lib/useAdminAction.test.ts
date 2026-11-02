import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useAdminAction } from "./useAdminAction";

function deferredResponse() {
  let resolve!: (value: unknown) => void;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe("useAdminAction", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("tracks busy per key and clears it when the run settles", async () => {
    const pending = deferredResponse();
    fetchMock.mockImplementationOnce(() => pending.promise);
    const { result } = renderHook(() => useAdminAction());

    let run!: Promise<boolean>;
    await act(async () => {
      run = result.current.run("save", { url: "/api/items", init: { method: "POST" } });
      await Promise.resolve();
    });
    expect(result.current.isBusy("save")).toBe(true);
    expect(result.current.busy).toBe(true);

    await act(async () => {
      pending.resolve({ ok: true, status: 200, json: async () => ({}) });
      await run;
    });
    expect(result.current.isBusy("save")).toBe(false);
    expect(result.current.busy).toBe(false);
  });

  it("blocks a second run for the same key while one is in flight", async () => {
    const pending = deferredResponse();
    fetchMock.mockImplementationOnce(() => pending.promise);
    const { result } = renderHook(() => useAdminAction());

    let first!: Promise<boolean>;
    let second!: Promise<boolean>;
    await act(async () => {
      first = result.current.run("save", { url: "/api/items" });
      second = await result.current.run("save", { url: "/api/items" });
    });
    expect(await second).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      pending.resolve({ ok: true, status: 200, json: async () => ({}) });
      await first;
    });
    expect(result.current.busy).toBe(false);
  });

  it("keeps unrelated keys independent", async () => {
    const pending = deferredResponse();
    fetchMock.mockImplementationOnce(() => pending.promise);
    const { result } = renderHook(() => useAdminAction());

    let run!: Promise<boolean>;
    await act(async () => {
      run = result.current.run("d1", { url: "/api/items/d1" });
      await Promise.resolve();
    });
    expect(result.current.isBusy("d2")).toBe(false);

    await act(async () => {
      pending.resolve({ ok: true, status: 200, json: async () => ({}) });
      await run;
    });
    expect(result.current.isBusy("d1")).toBe(false);
  });

  it("stores failures under errorKey while busy tracks the run key", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 409, json: async () => ({ error: "conflict" }) });
    const { result } = renderHook(() => useAdminAction());

    await act(async () => {
      await result.current.run("d1", { url: "/api/items/d1", errorKey: "status" });
    });
    expect(result.current.errors.status).toBe("conflict");
    expect(result.current.busy).toBe(false);

    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) });
    await act(async () => {
      await result.current.run("d1", { url: "/api/items/d1", errorKey: "status" });
    });
    expect(result.current.errors.status).toBeNull();
  });

  it("derives the message from a fallbackError function", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ detail: "bad" }) });
    const { result } = renderHook(() => useAdminAction());

    await act(async () => {
      await result.current.run("save", {
        url: "/api/items",
        fallbackError: (failure) => `Action failed (${failure.status}): ${failure.body.detail ?? "unknown error"}`,
      });
    });
    expect(result.current.errors.save).toBe("Action failed (400): bad");
  });

  it("uses networkError when the request throws", async () => {
    fetchMock.mockRejectedValueOnce(new Error("boom"));
    const { result } = renderHook(() => useAdminAction());

    await act(async () => {
      await result.current.run("save", { url: "/api/items", networkError: "Request failed  -  try again" });
    });
    expect(result.current.errors.save).toBe("Request failed  -  try again");
    expect(result.current.busy).toBe(false);
  });

  it("resolves validation errors through setError without running", async () => {
    const { result } = renderHook(() => useAdminAction());

    act(() => {
      result.current.setError("plan", "Reason must be at least 3 characters");
    });
    expect(result.current.errors.plan).toBe("Reason must be at least 3 characters");
    expect(fetchMock).not.toHaveBeenCalled();

    act(() => {
      result.current.setError("plan", null);
    });
    expect(result.current.errors.plan).toBeNull();
  });

  it("awaits onSuccess with the parsed body before settling", async () => {
    let settled = false;
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ ok: true }) });
    const { result } = renderHook(() => useAdminAction());

    await act(async () => {
      await result.current.run("save", {
        url: "/api/items",
        init: { method: "POST" },
        onSuccess: async (body) => {
          await Promise.resolve();
          settled = body.ok === true;
        },
      });
    });
    expect(settled).toBe(true);
    expect(result.current.busy).toBe(false);
    const init = fetchMock.mock.calls[0][1] as RequestInit | undefined;
    expect(init?.method).toBe("POST");
  });
});
