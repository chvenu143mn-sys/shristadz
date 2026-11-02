import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useAdminList } from "./useAdminList";

type Row = { id: string };

const parse = (data: any) => ({ rows: (data.items ?? []) as Row[], total: data.total ?? 0 });

describe("useAdminList", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ items: [{ id: "1" }], total: 7 }) }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("loads rows and total from the endpoint", async () => {
    const { result } = renderHook(() => useAdminList<Row>({ path: "/api/items", parse }));

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.rows).toHaveLength(1));
    expect(result.current.total).toBe(7);
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/items");
  });

  it("serializes params into the query string", async () => {
    const { result } = renderHook(() =>
      useAdminList<Row>({ path: "/api/items", params: { status: "open", q: "abc" }, parse })
    );

    await waitFor(() => expect(result.current.rows).toHaveLength(1));
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/items?q=abc&status=open");
  });

  it("does not refetch when params are unchanged", async () => {
    const { result, rerender } = renderHook(
      ({ q }: { q: string }) => useAdminList<Row>({ path: "/api/items", params: { q }, parse }),
      { initialProps: { q: "" } }
    );

    await waitFor(() => expect(result.current.rows).toHaveLength(1));
    rerender({ q: "" });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("debounces param changes into a single request", async () => {
    vi.useFakeTimers();
    const { rerender } = renderHook(
      ({ q }: { q: string }) => useAdminList<Row>({ path: "/api/items", params: { q }, debounceMs: 250, parse }),
      { initialProps: { q: "" } }
    );

    rerender({ q: "a" });
    rerender({ q: "ab" });
    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(249);
    });
    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/items?q=ab");
  });

  it("keeps previous rows and reports an error when a refetch fails", async () => {
    const { result } = renderHook(() => useAdminList<Row>({ path: "/api/items", parse }));

    await waitFor(() => expect(result.current.rows).toHaveLength(1));

    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) });
    await act(async () => {
      await result.current.refetch();
    });

    expect(result.current.rows).toHaveLength(1);
    expect(result.current.error).toBe("Failed to load (500)");
    expect(result.current.loading).toBe(false);

    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.error).toBeNull();
  });

  it("clears the error at refetch start when asked to", async () => {
    const { result } = renderHook(() =>
      useAdminList<Row>({ path: "/api/items", parse, clearErrorOnRefetch: true })
    );

    await waitFor(() => expect(result.current.rows).toHaveLength(1));

    fetchMock.mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) });
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.error).toBe("Failed to load (503)");

    let releaseFetch!: (value: unknown) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseFetch = resolve;
        })
    );
    await act(async () => {
      void result.current.refetch();
    });
    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(true);

    await act(async () => {
      releaseFetch({ ok: true, status: 200, json: async () => ({ items: [{ id: "9" }], total: 1 }) });
    });
    expect(result.current.rows).toHaveLength(1);
    expect(result.current.error).toBeNull();
  });
});
