import { createElement, type ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpcMock, getUserMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  getUserMock: vi.fn(),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ rpc: rpcMock, auth: { getUser: getUserMock } }),
}));

vi.mock("@/lib/realtime", () => ({
  useLiveTable: () => undefined,
  useOnLive: () => undefined,
  useThrottledLive: (fn: (...args: never[]) => unknown) => fn,
}));

import { useUnreadCount } from "./useUnreadCount";
import { UnreadCountProvider } from "@/providers/unread-count-provider";

// happy-dom's document.cookie setter ignores deletion (`= ""`, past expiry),
// so cookies leak across tests. Shadow it with a per-test store instead.
let cookieStore = "";

function Wrapper({ children }: { children: ReactNode }) {
  return createElement(UnreadCountProvider, null, children);
}

const useThreeConsumers = () => [useUnreadCount(), useUnreadCount(), useUnreadCount()];

function countPollStarts(calls: readonly unknown[][]): number {
  return calls.filter((call) => call[1] === 60_000).length;
}

describe("useUnreadCount behind one UnreadCountProvider", () => {
  beforeEach(() => {
    cookieStore = "";
    Object.defineProperty(document, "cookie", {
      configurable: true,
      get: () => cookieStore,
      set: (value: string) => {
        cookieStore = value;
      },
    });
    rpcMock.mockReset().mockResolvedValue({ data: 5 });
    getUserMock.mockReset().mockResolvedValue({ data: { user: { id: "user-1" } } });
  });

  it("fetches once for three consumers when the session marker is visible", async () => {
    document.cookie = "gn_authed=1";
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/notifications/unread")) {
        return { ok: true, status: 200, json: async () => ({ count: 5 }) } as Response;
      }
      return { ok: false, status: 404, json: async () => ({}) } as Response;
    });
    vi.stubGlobal("fetch", fetchMock);
    const setIntervalSpy = vi.spyOn(globalThis, "setInterval");
    try {
      const { result } = renderHook(useThreeConsumers, { wrapper: Wrapper });

      await waitFor(() => expect(result.current[0].count).toBe(5));
      expect(result.current[1].count).toBe(5);
      expect(result.current[2].count).toBe(5);
      expect(
        fetchMock.mock.calls.filter((call) => String(call[0]).includes("/api/notifications/unread"))
      ).toHaveLength(1);
      expect(getUserMock).toHaveBeenCalledTimes(1);
      expect(countPollStarts(setIntervalSpy.mock.calls)).toBe(1);
    } finally {
      setIntervalSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("never fetches without any session signal", async () => {
    const fetchMock = vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) } as Response));
    vi.stubGlobal("fetch", fetchMock);
    const setIntervalSpy = vi.spyOn(globalThis, "setInterval");
    try {
      const { result } = renderHook(useThreeConsumers, { wrapper: Wrapper });

      await waitFor(() => expect(result.current.every((v) => v.count === 0)).toBe(true));
      expect(fetchMock).not.toHaveBeenCalled();
      expect(rpcMock).not.toHaveBeenCalled();
      expect(getUserMock).not.toHaveBeenCalled();
      expect(countPollStarts(setIntervalSpy.mock.calls)).toBe(0);
    } finally {
      setIntervalSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("keeps serving a zero count when rendered with no provider at all", () => {
    const { result } = renderHook(() => useUnreadCount());

    expect(result.current).toEqual({ count: 0 });
    expect(rpcMock).not.toHaveBeenCalled();
  });
});
