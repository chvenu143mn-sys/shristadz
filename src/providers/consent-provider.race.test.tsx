import { act, cleanup, render } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConsentProvider } from "@/providers/consent-provider";
import { useConsent } from "@/providers/consent-context";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/feed",
}));

vi.mock("@/services/analytics", () => ({
  applyAnalyticsConsent: vi.fn(async () => undefined),
  trackPageView: vi.fn(),
  identifyUser: vi.fn(),
}));

type PendingCall = { url: string; init?: RequestInit; resolve: (r: Response) => void };

class DeferredFetch {
  calls: PendingCall[] = [];
  handler = vi.fn(
    (url: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
      new Promise<Response>((resolve) => {
        this.calls.push({ url: String(url), init, resolve });
      })
  );
  flush(index: number, status = 200): void {
    const c = this.calls[index];
    c.resolve({ ok: status >= 200 && status < 300, status } as Response);
  }
}

function Probe({ onReady }: { onReady: (ctx: ReturnType<typeof useConsent>) => void }) {
  const ctx = useConsent();
  useEffect(() => {
    onReady(ctx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx]);
  return null;
}

describe("consent provider race conditions", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.cookie = "gn_authed=; Max-Age=-1"; // guest
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("rapid grant then withdrawal: the withdrawal wins and both writes are sent in order", async () => {
    const df = new DeferredFetch();
    vi.stubGlobal("fetch", df.handler);
    let ctx: ReturnType<typeof useConsent> | null = null;
    render(
      <ConsentProvider>
        <Probe onReady={(c) => { ctx = c; }} />
      </ConsentProvider>
    );
    await act(async () => { await new Promise((r) => setTimeout(r, 1200)); });
    act(() => {
      ctx!.decide(true);
      ctx!.decide(false);
    });
    // Let microtasks queue both requests, then resolve in order.
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    const consentCalls = df.calls.filter((c) => c.url.includes("/api/legal/consent"));
    expect(consentCalls.length).toBeGreaterThanOrEqual(2);
    df.flush(0); df.flush(1);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    const stored = JSON.parse(window.localStorage.getItem("getnayi-consent:ANALYTICS") ?? "{}");
    expect(stored.state).toBe("declined"); // latest decision wins locally
    const bodies = consentCalls.map((c) => { try { return JSON.parse(String(c.init?.body)); } catch { return null; } });
    expect(bodies[0]?.action).toBe("grant");
    expect(bodies[1]?.action).toBe("withdraw");
  });

  it("rapid withdrawal then re-grant: the re-grant wins", async () => {
    const df = new DeferredFetch();
    vi.stubGlobal("fetch", df.handler);
    let ctx: ReturnType<typeof useConsent> | null = null;
    render(
      <ConsentProvider>
        <Probe onReady={(c) => { ctx = c; }} />
      </ConsentProvider>
    );
    await act(async () => { await new Promise((r) => setTimeout(r, 1200)); });
    act(() => {
      ctx!.decide(false);
      ctx!.decide(true);
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    const consentCalls = df.calls.filter((c) => c.url.includes("/api/legal/consent"));
    expect(consentCalls.length).toBeGreaterThanOrEqual(2);
    df.flush(0); df.flush(1);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    const stored = JSON.parse(window.localStorage.getItem("getnayi-consent:ANALYTICS") ?? "{}");
    expect(stored.state).toBe("granted");
    const bodies = consentCalls.map((c) => { try { return JSON.parse(String(c.init?.body)); } catch { return null; } });
    expect(bodies[0]?.action).toBe("withdraw");
    expect(bodies[1]?.action).toBe("grant");
  });

  it("server failure with successful local storage keeps the local decision (no rollback)", async () => {
    const df = new DeferredFetch();
    vi.stubGlobal("fetch", df.handler);
    let ctx: ReturnType<typeof useConsent> | null = null;
    render(
      <ConsentProvider>
        <Probe onReady={(c) => { ctx = c; }} />
      </ConsentProvider>
    );
    await act(async () => { await new Promise((r) => setTimeout(r, 1200)); });
    act(() => { ctx!.decide(true); });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    df.flush(0, 500); // server failure (5xx triggers retry; keep test fast by checking local)
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    const stored = JSON.parse(window.localStorage.getItem("getnayi-consent:ANALYTICS") ?? "{}");
    expect(stored.state).toBe("granted"); // local stands; no stale server rollback
  });

  it("a server DENIED consent row merges to local declined (server truth wins)", async () => {
    document.cookie = "sb-test-auth-token=abc"; // signed in
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: RequestInfo | URL): Promise<Response> => {
        const u = String(url);
        if (u.includes("/api/legal/consent")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              data: [{ purpose: "ANALYTICS", status: "DENIED", updated_at: new Date().toISOString() }],
            }),
          } as Response;
        }
        if (u.includes("/api/legal/status")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              status: { documents: [], pendingRequirements: [], pendingNotifications: [], hasBlockingReacceptance: false },
            }),
          } as Response;
        }
        return { ok: true, status: 200, json: async () => ({ id: "u1", isMinor: false }) } as Response;
      })
    );
    render(
      <ConsentProvider>
        <Probe onReady={() => {}} />
      </ConsentProvider>
    );
    await act(async () => { await new Promise((r) => setTimeout(r, 1200)); });
    const stored = JSON.parse(window.localStorage.getItem("getnayi-consent:ANALYTICS") ?? "{}");
    expect(stored.state).toBe("declined");
  });
});
