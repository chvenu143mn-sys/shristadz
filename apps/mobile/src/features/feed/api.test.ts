import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fetchFeedPage } from "./api";

const okPage = { videos: [], nextCursor: undefined, viewerId: null };

function okResponse(body: unknown = okPage) {
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    json: async () => body,
  };
}

let sessionAccessToken: string | null = null;
let getSessionThrows = false;

const mockGetSession = vi.fn(async () => {
  if (getSessionThrows) throw new Error("session read failed");
  return { data: { session: sessionAccessToken ? { access_token: sessionAccessToken } : null } };
});

vi.mock("../../lib/supabase", () => ({
  getSupabase: vi.fn(() => ({ auth: { getSession: mockGetSession } })),
}));

beforeEach(() => {
  sessionAccessToken = null;
  getSessionThrows = false;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("fetchFeedPage", () => {
  it("requests /api/feed with default params and the production base URL", async () => {
    let calledUrl = "";
    let calledInit: { headers?: Record<string, string> } = {};
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown, init?: { headers?: Record<string, string> }) => {
        calledUrl = String(input);
        calledInit = init ?? {};
        return okResponse();
      }),
    );

    const page = await fetchFeedPage();

    expect(page).toEqual(okPage);
    const url = new URL(calledUrl);
    expect(url.origin).toBe("https://www.getnayi.com");
    expect(url.pathname).toBe("/api/feed");
    expect(url.searchParams.get("limit")).toBe("12");
    expect(url.searchParams.get("tab")).toBe("for-you");
    expect(url.searchParams.get("viewerRequired")).toBe("1");
    expect(url.searchParams.get("cursor")).toBeNull();
    expect(calledInit.headers?.Authorization).toBeUndefined();
  });

  it("sends the session token as a bearer header and drops viewerRequired when authed", async () => {
    sessionAccessToken = "session-token-123";
    let calledUrl = "";
    let calledInit: { headers?: Record<string, string> } = {};
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown, init?: { headers?: Record<string, string> }) => {
        calledUrl = String(input);
        calledInit = init ?? {};
        return okResponse();
      }),
    );

    await fetchFeedPage();

    const url = new URL(calledUrl);
    expect(url.searchParams.has("viewerRequired")).toBe(false);
    expect(calledInit.headers?.Authorization).toBe("Bearer session-token-123");
  });

  it("keeps the anonymous path when no session exists", async () => {
    let calledUrl = "";
    let calledInit: { headers?: Record<string, string> } = {};
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown, init?: { headers?: Record<string, string> }) => {
        calledUrl = String(input);
        calledInit = init ?? {};
        return okResponse();
      }),
    );

    await fetchFeedPage();

    const url = new URL(calledUrl);
    expect(url.searchParams.get("viewerRequired")).toBe("1");
    expect(calledInit.headers?.Authorization).toBeUndefined();
  });

  it("degrades to the anonymous path when the session read fails", async () => {
    getSessionThrows = true;
    let calledUrl = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown) => {
        calledUrl = String(input);
        return okResponse();
      }),
    );

    await fetchFeedPage();

    const url = new URL(calledUrl);
    expect(url.searchParams.get("viewerRequired")).toBe("1");
  });

  it("passes cursor, tab, limit and a custom baseUrl", async () => {
    let calledUrl = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown) => {
        calledUrl = String(input);
        return okResponse();
      }),
    );

    await fetchFeedPage({ baseUrl: "https://staging.getnayi.com", limit: 24, tab: "following", cursor: "opaque-123" });

    const url = new URL(calledUrl);
    expect(url.origin).toBe("https://staging.getnayi.com");
    expect(url.searchParams.get("limit")).toBe("24");
    expect(url.searchParams.get("tab")).toBe("following");
    expect(url.searchParams.get("cursor")).toBe("opaque-123");
    expect(url.searchParams.get("viewerRequired")).toBe("1");
  });

  it("omits the cursor param when none is provided", async () => {
    let calledUrl = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown) => {
        calledUrl = String(input);
        return okResponse();
      }),
    );

    await fetchFeedPage({ cursor: undefined });

    expect(new URL(calledUrl).searchParams.has("cursor")).toBe(false);
  });

  it("throws on a non-OK response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 500,
        statusText: "Internal Server Error",
        json: async () => ({}),
      })),
    );

    await expect(fetchFeedPage()).rejects.toThrow(/500/);
  });

  it("throws on a malformed body", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => okResponse({ notVideos: true })));

    await expect(fetchFeedPage()).rejects.toThrow(/malformed/);
  });

  it("forwards the AbortSignal to fetch", async () => {
    let gotSignal: AbortSignal | undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: unknown, init?: { signal?: AbortSignal }) => {
        gotSignal = init?.signal;
        return okResponse();
      }),
    );

    const controller = new AbortController();
    await fetchFeedPage({ signal: controller.signal });

    expect(gotSignal).toBe(controller.signal);
  });
});
