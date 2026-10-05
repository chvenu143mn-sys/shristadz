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

// happy-dom's document.cookie setter ignores deletion (`= ""`, past expiry),
// so cookies leak across tests. Shadow it with a per-test store instead.
let cookieStore = "";

describe("useUnreadCount session gate", () => {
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

  it("fetches when only the middleware session marker is visible (sb- cookie HttpOnly-hidden)", async () => {
    document.cookie = "gn_authed=1";
    const { result } = renderHook(() => useUnreadCount());

    await waitFor(() => expect(result.current.count).toBe(5));
    expect(rpcMock).toHaveBeenCalledTimes(1);
  });

  it("never fetches without any session signal", async () => {
    const { result } = renderHook(() => useUnreadCount());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.count).toBe(0);
    expect(rpcMock).not.toHaveBeenCalled();
  });
});
