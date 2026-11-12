import { beforeEach, expect, it, vi } from "vitest";
import { completeGoogleProfile } from "./actions";

const { rpcMock, revalidateMock, cookieNamesMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  revalidateMock: vi.fn(),
  cookieNamesMock: vi.fn((): string[] => []),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc: rpcMock }),
}));
vi.mock("next/cache", () => ({ revalidatePath: revalidateMock }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ getAll: () => cookieNamesMock().map((name) => ({ name, value: "v" })) }),
}));

function formData(birthYear = "1990"): FormData {
  const fd = new FormData();
  fd.set("name", "Test User");
  fd.set("username", "testuser123");
  fd.set("birthDay", "15");
  fd.set("birthMonth", "1");
  fd.set("birthYear", birthYear);
  return fd;
}

beforeEach(() => {
  rpcMock.mockReset();
  revalidateMock.mockReset();
  cookieNamesMock.mockReset();
  cookieNamesMock.mockReturnValue([]);
  rpcMock.mockResolvedValue({ data: { ok: true }, error: null });
});

it("returns session-expired when no Supabase session cookie exists, without calling the RPC", async () => {
  const res = await completeGoogleProfile({}, formData());
  expect(res).toEqual({ error: "Your session expired. Please sign in again." });
  expect(rpcMock).not.toHaveBeenCalled();
});

it("proceeds when a session cookie exists even if a live getUser round-trip would fail", async () => {
  cookieNamesMock.mockReturnValue(["sb-testref-auth-token"]);
  const res = await completeGoogleProfile({}, formData());
  expect(res).toEqual({ success: true });
  expect(rpcMock).toHaveBeenCalledOnce();
  expect(revalidateMock).toHaveBeenCalled();
});

it("maps RPC unauthenticated to the clear session-expired message", async () => {
  cookieNamesMock.mockReturnValue(["sb-testref-auth-token"]);
  rpcMock.mockResolvedValue({ data: { ok: false, error: "unauthenticated" }, error: null });
  const res = await completeGoogleProfile({}, formData());
  expect(res).toEqual({ error: "Your session expired. Please sign in again." });
});

it("keeps the generic retry message for a transient RPC network error", async () => {
  cookieNamesMock.mockReturnValue(["sb-testref-auth-token"]);
  rpcMock.mockResolvedValue({ data: null, error: { message: "timeout" } });
  const res = await completeGoogleProfile({}, formData());
  expect(res).toEqual({ error: "We couldn't save your profile. Please try again." });
});
