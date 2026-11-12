import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { exchangeMock, getUserMock, rpcMock } = vi.hoisted(() => ({
  exchangeMock: vi.fn(),
  getUserMock: vi.fn(),
  rpcMock: vi.fn(),
}));

let setAllMock: ((cookies: Array<{ name: string; value: string; options?: object }>) => void) | null = null;

vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _anon: string, opts: { cookies: { getAll(): unknown[]; setAll(c: Array<{ name: string; value: string; options?: object }>): void } }) => {
    setAllMock = opts.cookies.setAll;
    return {
      auth: {
        exchangeCodeForSession: exchangeMock,
        getUser: getUserMock,
      },
      rpc: rpcMock,
    };
  },
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { GET } from "./route";

function callbackRequest(next: string): NextRequest {
  return new NextRequest(
    `https://www.getnayi.com/auth/callback?code=abc&next=${encodeURIComponent(next)}`
  );
}

beforeEach(() => {
  exchangeMock.mockReset();
  getUserMock.mockReset();
  rpcMock.mockReset();
  setAllMock = null;
  rpcMock.mockImplementation(async () => ({ data: false, error: null }));
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://xyz.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

it("bounces to login when the code exchange fails and no session exists", async () => {
  exchangeMock.mockResolvedValue({ error: { message: "invalid flow state, no valid flow state found" } });
  getUserMock.mockResolvedValue({ data: { user: null } });

  const res = await GET(callbackRequest("/profile"));

  expect(res.headers.get("location")).toBe("https://www.getnayi.com/login?error=callback_error");
});

it("resumes the flow when the exchange fails but a session already exists (duplicate callback)", async () => {
  exchangeMock.mockResolvedValue({ error: { message: "invalid flow state, no valid flow state found" } });
  getUserMock.mockResolvedValue({ data: { user: { id: "u1" } } });

  const res = await GET(callbackRequest("/profile"));

  const location = res.headers.get("location");
  expect(location).not.toBe("https://www.getnayi.com/login?error=callback_error");
  expect(location).toBe("https://www.getnayi.com/profile");
});

it("keeps the normal flow on a successful exchange", async () => {
  exchangeMock.mockImplementation(async () => {
    setAllMock?.([{ name: "sb-xyz-auth-token", value: "session", options: { path: "/" } }]);
    return { error: null };
  });
  getUserMock.mockResolvedValue({ data: { user: { id: "u1" } } });

  const res = await GET(callbackRequest("/profile"));

  expect(res.headers.get("location")).toBe("https://www.getnayi.com/profile");
  expect(res.cookies.get("sb-xyz-auth-token")?.value).toBe("session");
});

it("keeps the session cookies when redirecting a new Google user to profile setup", async () => {
  exchangeMock.mockImplementation(async () => {
    setAllMock?.([{ name: "sb-xyz-auth-token", value: "session", options: { path: "/" } }]);
    return { error: null };
  });
  getUserMock.mockResolvedValue({ data: { user: { id: "u1" } } });
  rpcMock.mockImplementation(async (fn: string) => {
    if (fn === "needs_profile_setup") return { data: true, error: null };
    return { data: null, error: null };
  });

  const res = await GET(callbackRequest("/profile"));

  expect(res.headers.get("location")).toBe("https://www.getnayi.com/auth/profile-setup");
  // The session cookie must survive the setup redirect — this was the bug.
  expect(res.cookies.get("sb-xyz-auth-token")?.value).toBe("session");
});
