import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.stubGlobal("document", { cookie: "" });
vi.stubGlobal("window", { location: { pathname: "/feed" } });

import { hasSessionCookie, invalidateFlowRole, syncRoleForPath } from "./client-role";

const setCookie = (v: string) => {
  (document as { cookie: string }).cookie = v;
};

beforeEach(() => {
  // afterEach unstubAllGlobals restores happy-dom's real document, whose
  // cookie setter IGNORES `= ""` (cookies then leak across tests). Re-stub a
  // fresh clean document per test so each starts with no session.
  vi.stubGlobal("document", { cookie: "" });
  setCookie("");
  invalidateFlowRole();
  vi.restoreAllMocks();
});

afterEach(() => vi.unstubAllGlobals());

describe("hasSessionCookie", () => {
  it("detects the supabase auth cookie and ignores others", () => {
    expect(hasSessionCookie()).toBe(false);
    setCookie("other=1; sb-abc-auth-token=xyz");
    expect(hasSessionCookie()).toBe(true);
    setCookie("sb-abc-auth-token.0=xyz");
    expect(hasSessionCookie()).toBe(true);
    setCookie("foo=bar");
    expect(hasSessionCookie()).toBe(false);
  });

  it("trusts the middleware session marker when the real cookie is HttpOnly-hidden", () => {
    setCookie("foo=bar");
    expect(hasSessionCookie()).toBe(false);
    setCookie("gn_authed=1");
    expect(hasSessionCookie()).toBe(true);
  });
});

describe("syncRoleForPath", () => {
  it("fetches once and caches the role", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ role: "CREATOR" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    setCookie("sb-x-auth-token=1");

    const first = await syncRoleForPath();
    const second = await syncRoleForPath();
    expect(first).toBe("CREATOR");
    expect(second).toBe("CREATOR");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("invalidates and refetches when the session cookie disappears (logout)", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ role: "CREATOR" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    setCookie("sb-x-auth-token=1");
    await syncRoleForPath();

    setCookie("");
    const afterLogout = await syncRoleForPath();
    expect(afterLogout).toBeNull();

    setCookie("sb-x-auth-token=2");
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ role: "USER" }) });
    const afterLogin = await syncRoleForPath();
    expect(afterLogin).toBe("USER");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns null without a session and never fetches", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    setCookie("");
    expect(await syncRoleForPath()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("caches a null role that the server returned for a session", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ role: null }),
    });
    vi.stubGlobal("fetch", fetchMock);
    setCookie("sb-x-auth-token=1");

    expect(await syncRoleForPath()).toBeNull();
    expect(await syncRoleForPath()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not cache a failed role fetch and retries on the next call", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({}),
    });
    vi.stubGlobal("fetch", fetchMock);
    setCookie("sb-x-auth-token=1");

    expect(await syncRoleForPath()).toBeNull();
    expect(await syncRoleForPath()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
