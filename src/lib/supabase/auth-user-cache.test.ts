import { describe, expect, it, vi, beforeEach } from "vitest";

/**
 * React's `cache()` is a request-scoped memo: inside a render it memoises per
 * call-site + arguments, and OUTSIDE a render (no dispatcher  -  e.g. a route
 * handler) it is a plain pass-through that memoises nothing. Both halves are
 * load-bearing for the auth store, so the mock reproduces both exactly.
 *
 * `__REQ__` is the "current request". Setting it to a fresh object is what a new
 * incoming request looks like; setting it to null is what a route handler looks
 * like.
 */
vi.mock("react", () => ({
  cache:
    (fn: (...a: unknown[]) => unknown) =>
    (...args: unknown[]) => {
      const req = (globalThis as { __REQ__?: { memo: Map<unknown, Map<unknown, unknown>> } }).__REQ__;
      if (!req) return fn(...args); // no dispatcher -> no memoisation at all
      let m = req.memo.get(fn);
      if (!m) {
        m = new Map();
        req.memo.set(fn, m);
      }
      if (!m.has(args[0])) m.set(args[0], fn(...args));
      return m.get(args[0]);
    },
}));

vi.mock("server-only", () => ({}));

import { rememberAuthUser, verifyAuthUser, rememberFlowProfile, recallFlowProfile } from "./auth-user-cache";

const g = globalThis as unknown as { __REQ__?: { memo: Map<unknown, Map<unknown, unknown>> } | null };

function newRequest() {
  g.__REQ__ = { memo: new Map() };
}

/** A stand-in for the request-scoped Supabase client (@/lib/supabase/server is cache()d). */
function fakeClient(getUser: () => Promise<unknown>) {
  return { id: Symbol("client"), auth: { getUser } };
}
const okUser = (id: string) => ({ data: { user: { id, email: `${id}@x.test` } }, error: null });

beforeEach(() => {
  newRequest();
  vi.restoreAllMocks();
});

describe("verifyAuthUser  -  one GoTrue verification per request", () => {
  it("concurrent callers (Server Component + layout) share ONE in-flight getUser()", async () => {
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const client = fakeClient(async () => {
      calls++;
      await gate; // hold it open so both callers are genuinely concurrent
      return okUser("u1");
    });

    const a = verifyAuthUser(client as never);
    const b = verifyAuthUser(client as never);
    release();
    const [ra, rb] = await Promise.all([a, b]);

    expect(calls).toBe(1);
    expect(ra).toBe(rb); // literally the same promise/result
  });

  it("a later caller in the SAME request reuses the settled answer  -  still one call", async () => {
    let calls = 0;
    const client = fakeClient(async () => {
      calls++;
      return okUser("u1");
    });
    await verifyAuthUser(client as never);
    await verifyAuthUser(client as never);
    await verifyAuthUser(client as never);
    expect(calls).toBe(1);
  });

  it("a DIFFERENT request does not inherit the previous request's result", async () => {
    let calls = 0;
    const client = fakeClient(async () => {
      calls++;
      return okUser("u1");
    });
    const first = await verifyAuthUser(client as never);
    expect((first as { data: { user: { id: string } } }).data.user.id).toBe("u1");

    newRequest(); // next request
    const second = await verifyAuthUser(client as never);
    expect(calls).toBe(2); // verified again, not replayed from the old request
    expect((second as { data: { user: { id: string } } }).data.user.id).toBe("u1");
  });

  it("two users in one request never share an authenticated result", async () => {
    const clientA = fakeClient(async () => okUser("alice"));
    const clientB = fakeClient(async () => okUser("bob"));
    const [ra, rb] = await Promise.all([verifyAuthUser(clientA as never), verifyAuthUser(clientB as never)]);
    expect((ra as { data: { user: { id: string } } }).data.user.id).toBe("alice");
    expect((rb as { data: { user: { id: string } } }).data.user.id).toBe("bob");
  });

  it("a REJECTED verification is not cached  -  the next caller re-verifies", async () => {
    let calls = 0;
    const client = fakeClient(async () => {
      calls++;
      if (calls === 1) throw new Error("network down");
      return okUser("u1");
    });
    await expect(verifyAuthUser(client as never)).rejects.toThrow("network down");
    const recovered = await verifyAuthUser(client as never);
    expect(calls).toBe(2);
    expect((recovered as { data: { user: { id: string } } }).data.user.id).toBe("u1");
  });

  it("an ERRORED (non-throwing) getUser is not cached either", async () => {
    let calls = 0;
    const client = fakeClient(async () => {
      calls++;
      return calls === 1
        ? { data: { user: null }, error: { message: "invalid JWT" } }
        : okUser("u1");
    });
    const bad = await verifyAuthUser(client as never);
    expect((bad as { error: unknown }).error).toEqual({ message: "invalid JWT" });
    const good = await verifyAuthUser(client as never);
    expect(calls).toBe(2);
    expect((good as { data: { user: { id: string } } }).data.user.id).toBe("u1");
  });

  it("outside a render (route handler) cache() does not memoise  -  no sharing, no leak", async () => {
    g.__REQ__ = null;
    let calls = 0;
    const client = fakeClient(async () => {
      calls++;
      return okUser("u1");
    });
    await verifyAuthUser(client as never);
    await verifyAuthUser(client as never);
    expect(calls).toBe(2); // each call is independent, exactly as before the change
  });

  it("rememberAuthUser short-circuits the next verify  -  the refreshSession recovery path", async () => {
    let calls = 0;
    const client = fakeClient(async () => {
      calls++;
      return { data: { user: null }, error: { message: "expired" } };
    });
    const failed = await verifyAuthUser(client as never);
    expect((failed as { error: unknown }).error).toBeTruthy();

    // getFlowState refreshed the session and published the new identity.
    rememberAuthUser(client as never, okUser("u1") as never);

    const recovered = await verifyAuthUser(client as never);
    expect(calls).toBe(1); // no second network call
    expect((recovered as { data: { user: { id: string } } }).data.user.id).toBe("u1");
  });

  it("rememberAuthUser refuses to publish a failed result", async () => {
    let calls = 0;
    const client = fakeClient(async () => {
      calls++;
      return okUser("u1");
    });
    rememberAuthUser(client as never, { data: { user: null }, error: { message: "nope" } } as never);
    await verifyAuthUser(client as never);
    expect(calls).toBe(1);
  });
});

describe("flow-profile hand-off  -  scoped exactly like the auth store", () => {
  const profile = {
    id: "u1",
    email: "u1@x.test",
    username: "venu",
    name: "Venu",
    image: null,
    role: "CREATOR",
    isAdmin: false,
    isVerified: false,
  };

  it("is readable by other modules in the same request", () => {
    const client = fakeClient(async () => okUser("u1"));
    expect(recallFlowProfile(client as never)).toBeUndefined();
    rememberFlowProfile(client as never, profile);
    expect(recallFlowProfile(client as never)).toEqual(profile);
  });

  it("does NOT survive into the next request", () => {
    const client = fakeClient(async () => okUser("u1"));
    rememberFlowProfile(client as never, profile);
    newRequest();
    expect(recallFlowProfile(client as never)).toBeUndefined();
  });

  it("is not shared between two clients/users in one request", () => {
    const a = fakeClient(async () => okUser("alice"));
    const b = fakeClient(async () => okUser("bob"));
    rememberFlowProfile(a as never, { ...profile, id: "alice" });
    expect(recallFlowProfile(b as never)).toBeUndefined();
  });

  it("ignores a null / id-less row so getCurrentUser falls back to its own RPC", () => {
    const client = fakeClient(async () => okUser("u1"));
    rememberFlowProfile(client as never, null);
    expect(recallFlowProfile(client as never)).toBeUndefined();
  });
});
