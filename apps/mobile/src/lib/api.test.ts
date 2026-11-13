import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiFetch, clearApiCache, invalidateAccessToken, prefetch } from "./api";

let sessionAccessToken: string | null = "session-token-123";
let getSessionCalls = 0;

const mockGetSession = vi.fn(async () => {
  getSessionCalls += 1;
  return {
    data: { session: sessionAccessToken ? { access_token: sessionAccessToken } : null },
  };
});

vi.mock("./supabase", () => ({
  getSupabase: vi.fn(() => ({ auth: { getSession: mockGetSession } })),
}));

function jsonResponse(body: unknown = { ok: true }) {
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    json: async () => body,
  };
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  sessionAccessToken = "session-token-123";
  getSessionCalls = 0;
  clearApiCache();
  fetchMock = vi.fn(async () => jsonResponse());
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("apiFetch", () => {
  it("attaches the session token as a bearer header", async () => {
    await apiFetch("/api/me");
    const init = fetchMock.mock.calls[0]?.[1] as { headers: Record<string, string> };
    expect(init.headers.Authorization).toBe("Bearer session-token-123");
  });

  it("reads the session once for several requests instead of once per request", async () => {
    await apiFetch("/api/me");
    await apiFetch("/api/saved");
    await apiFetch("/api/notifications");
    expect(getSessionCalls).toBe(1);
  });

  it("serves a repeated GET from the cache without hitting the network", async () => {
    const first = await apiFetch<{ v: number }>("/api/feed?limit=1");
    const second = await apiFetch<{ v: number }>("/api/feed?limit=1");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(second).toEqual(first);
  });

  it("does not cache across different URLs", async () => {
    await apiFetch("/api/feed?limit=1");
    await apiFetch("/api/feed?limit=2");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("deduplicates concurrent GETs into one network call", async () => {
    let release: (value: unknown) => void = () => {};
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    fetchMock.mockImplementation(async () => {
      await gate;
      return jsonResponse({ v: 1 });
    });

    const a = apiFetch("/api/deals?limit=20");
    const b = apiFetch("/api/deals?limit=20");
    release(undefined);

    const [ra, rb] = await Promise.all([a, b]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(rb).toEqual(ra);
  });

  it("bypasses the cache when refresh is requested", async () => {
    await apiFetch("/api/feed?limit=1");
    await apiFetch("/api/feed?limit=1", { refresh: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("never caches a mutation", async () => {
    await apiFetch("/api/videos/1/like", { method: "POST" });
    await apiFetch("/api/videos/1/like", { method: "POST" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("drops the cached token after a 401 so the next call re-reads the session", async () => {
    fetchMock.mockImplementation(async () => ({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      json: async () => ({}),
    }));

    await expect(apiFetch("/api/me")).rejects.toThrow(/401/);
    expect(getSessionCalls).toBe(1);

    fetchMock.mockImplementation(async () => jsonResponse());
    await apiFetch("/api/me");
    expect(getSessionCalls).toBe(2);
  });

  it("clears the response cache and the token together", async () => {
    await apiFetch("/api/feed?limit=1");
    clearApiCache();
    await apiFetch("/api/feed?limit=1");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(getSessionCalls).toBe(2);
  });

  it("invalidateAccessToken forces the next request to re-read the session", async () => {
    await apiFetch("/api/me");
    invalidateAccessToken();
    await apiFetch("/api/saved");
    expect(getSessionCalls).toBe(2);
  });

  it("prefetch warms the cache so the next read is free", async () => {
    prefetch("/api/deals?limit=20");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await apiFetch("/api/deals?limit=20");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
