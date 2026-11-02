import { renderHook, waitFor, act } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useUsernameAvailability } from "./useUsernameAvailability";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("reports available after the debounced server check", async () => {
  fetchMock.mockResolvedValueOnce({ json: async () => ({ available: true }) });
  const { result } = renderHook(() => useUsernameAvailability("golden"));
  expect(result.current.checking).toBe(true);
  await act(() => new Promise((r) => setTimeout(r, 310)));
  await waitFor(() => expect(result.current.available).toBe(true));
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/username/availability?username=golden",
    expect.objectContaining({ signal: expect.any(AbortSignal) }),
  );
});

it("marks taken names and never fetches for the current username", async () => {
  fetchMock.mockResolvedValueOnce({
    json: async () => ({ available: false, reason: "Username already taken" }),
  });
  const { result, rerender } = renderHook(
    ({ value }: { value: string }) => useUsernameAvailability(value, "myhandle"),
    { initialProps: { value: "othername" } },
  );
  await act(() => new Promise((r) => setTimeout(r, 310)));
  await waitFor(() => expect(result.current.taken).toBe(true));

  rerender({ value: "myhandle" });
  await act(() => new Promise((r) => setTimeout(r, 310)));
  expect(result.current.available).toBe(true);
  expect(result.current.taken).toBe(false);
  expect(result.current.message).toBe("This is your current username.");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("validates locally without a network call", async () => {
  const { result } = renderHook(() => useUsernameAvailability("ab"));
  expect(result.current.message).toBe("At least 3 characters.");
  expect(fetchMock).not.toHaveBeenCalled();
});

it("ignores stale responses (seq guard)", async () => {
  let resolveFirst: (v: { json: () => Promise<{ available: boolean }> }) => void = () => {};
  fetchMock.mockImplementationOnce(
    () => new Promise((res) => { resolveFirst = res; }),
  );
  fetchMock.mockImplementationOnce(
    () => new Promise((res) => res({ json: async () => ({ available: false, reason: "Boom" }) })),
  );
  const { result, rerender } = renderHook(
    ({ value }: { value: string }) => useUsernameAvailability(value),
    { initialProps: { value: "golden" } },
  );
  await act(() => new Promise((r) => setTimeout(r, 310)));
  rerender({ value: "goldenn" });
  await act(() => new Promise((r) => setTimeout(r, 310)));
  resolveFirst({ json: async () => ({ available: true }) });
  await waitFor(() => expect(result.current.message).toBe("Boom"));
  // The stale "golden" response arrived after "goldenn" was checked — it must be dropped.
  expect(result.current.message).not.toBe("Available!");
});
