import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/feed",
}));

vi.mock("@/services/analytics", () => ({
  applyAnalyticsConsent: vi.fn(async () => undefined),
  trackPageView: vi.fn(),
  identifyUser: vi.fn(),
}));

import { ConsentProvider } from "@/providers/consent-provider";
import type { StatusPayload } from "@/providers/consent-provider";
import { ConsentContext, type ConsentContextValue } from "@/providers/consent-context";
import { PreferencesDialog } from "@/features/legal/PreferencesDialog";
import { PolicyUpdateManager } from "@/features/legal/PolicyUpdateManager";

type Route = {
  match: (url: string) => boolean;
  handle: (url: string, init?: RequestInit) => { status: number; body: unknown };
};

function makeFetch(routes: Route[]) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    for (const route of routes) {
      if (route.match(url)) {
        const { status, body } = route.handle(url, init);
        return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
      }
    }
    return { ok: false, status: 404, json: async () => ({}) } as Response;
  });
}

const blockingDoc = {
  documentId: "d-terms",
  slug: "terms-of-service",
  title: "Terms of Service",
  isRequired: true,
  requiresAcceptance: true,
  latestVersionId: "v-terms",
  latestVersion: "1.0",
  status: "NOT_ACCEPTED",
} as const;

const consentRoute = (rows: unknown[] = []): Route => ({
  match: (u) => u.includes("/api/legal/consent"),
  handle: () => ({ status: 200, body: { data: rows } }),
});

function statusRoute(documents: unknown[]): Route {
  return {
    match: (u) => u.includes("/api/legal/status"),
    handle: () => ({
      status: 200,
      body: {
        status: {
          documents,
          pendingRequirements: [],
          pendingNotifications: [],
          hasBlockingReacceptance: false,
          hasDeclinedRequiredContract: false,
        },
        acceptances: [],
      },
    }),
  };
}

async function renderDialog() {
  render(
    <ConsentProvider>
      <div />
    </ConsentProvider>
  );
  return screen.findByRole("dialog", { name: "Your privacy choices" }, { timeout: 4000 });
}

/**
 * Escape on a native <dialog> is not a keydown the component listens for: the
 * element fires a non-bubbling `cancel` event, and that is what onCancel
 * handles. Dispatching keydown on document would test nothing.
 */
function pressEscape(dialog: HTMLElement) {
  fireEvent(dialog, new Event("cancel", { cancelable: true }));
}

describe("PreferencesDialog (tracking-only)", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    window.localStorage.clear();
    document.cookie = "gn_authed=1";
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("renders a tracking-only dialog for a guest with a close button, and never a policy list", async () => {
    vi.stubGlobal(
      "fetch",
      makeFetch([
        { match: (u) => u.includes("/api/legal/status"), handle: () => ({ status: 401, body: {} }) },
        consentRoute(),
      ])
    );

    const region = await renderDialog();

    expect(region).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Analytics" })).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Session replay" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Accept all" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save choices" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Only necessary" })).toBeTruthy();
    expect(screen.queryByText("Policies to accept")).toBeNull();
    expect(screen.queryByText("Subscription & Refund Policy")).toBeNull();
    expect(screen.queryByText("Please review")).toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
  });

  it("Save choices mirrors the toggles and closes", async () => {
    const consentBodies: Array<{ purpose: string; action: string; purposes?: string[] }> = [];
    vi.stubGlobal(
      "fetch",
      makeFetch([
        { match: (u) => u.includes("/api/legal/status"), handle: () => ({ status: 401, body: {} }) },
        {
          match: (u) => u.includes("/api/legal/consent"),
          handle: (_u, init) => {
            consentBodies.push(JSON.parse(String(init?.body)));
            return { status: 200, body: { ok: true } };
          },
        },
      ])
    );

    await renderDialog();
    fireEvent.click(screen.getByRole("switch", { name: "Analytics" }));
    fireEvent.click(screen.getByRole("button", { name: "Save choices" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull()
    );
    await waitFor(() => expect(consentBodies).toHaveLength(2));
    const grant = consentBodies.find((b) => b.action === "grant");
    const withdraw = consentBodies.find((b) => b.action === "withdraw");
    expect(grant?.purpose).toBe("ANALYTICS");
    expect(withdraw?.purpose).toBe("OPTIONAL_TRACKING");
    const analytics = JSON.parse(window.localStorage.getItem("getnayi-consent:ANALYTICS") ?? "{}");
    expect(analytics.state).toBe("granted");
    const replay = JSON.parse(window.localStorage.getItem("getnayi-consent:OPTIONAL_TRACKING") ?? "{}");
    expect(replay.state).toBe("declined");
  });

  it("cannot grant Session replay without Analytics, and clears it when Analytics is turned off", async () => {
    const consentBodies: Array<{ purpose?: string; purposes?: string[]; action: string }> = [];
    vi.stubGlobal(
      "fetch",
      makeFetch([
        { match: (u) => u.includes("/api/legal/status"), handle: () => ({ status: 401, body: {} }) },
        {
          match: (u) => u.includes("/api/legal/consent"),
          handle: (_u, init) => {
            consentBodies.push(JSON.parse(String(init?.body)));
            return { status: 200, body: { ok: true } };
          },
        },
      ])
    );

    await renderDialog();
    const replay = () => screen.getByRole("switch", { name: "Session replay" }) as HTMLButtonElement;

    // Dependency: a replay grant that Analytics cannot activate is impossible.
    expect(replay().disabled).toBe(true);
    fireEvent.click(replay());
    expect(replay().getAttribute("aria-checked")).toBe("false");

    fireEvent.click(screen.getByRole("switch", { name: "Analytics" }));
    await waitFor(() => expect(replay().disabled).toBe(false));
    fireEvent.click(replay());
    await waitFor(() => expect(replay().getAttribute("aria-checked")).toBe("true"));

    // Turning Analytics off auto-clears the dependent grant before it is saved.
    fireEvent.click(screen.getByRole("switch", { name: "Analytics" }));
    await waitFor(() => expect(replay().getAttribute("aria-checked")).toBe("false"));
    expect(replay().disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Save choices" }));
    await waitFor(() => expect(consentBodies).toHaveLength(1));
    expect(consentBodies[0].action).toBe("withdraw");
    expect(consentBodies[0].purposes?.slice().sort()).toEqual(["ANALYTICS", "OPTIONAL_TRACKING"]);
  });

  it("Retry replays the choice that failed instead of declining it", async () => {
    let localWriteFails = true;
    let serverFails = true;
    const attempts: Array<{ action: string; purposes?: string[] }> = [];
    const realSetItem = window.localStorage.setItem.bind(window.localStorage);
    vi.spyOn(window.localStorage, "setItem").mockImplementation((key: string, value: string) => {
      if (localWriteFails) throw new DOMException("quota", "QuotaExceededError");
      realSetItem(key, value);
    });
    vi.stubGlobal(
      "fetch",
      makeFetch([
        {
          match: (u) => u.includes("/api/legal/status"),
          handle: () => ({
            status: 200,
            body: {
              status: {
                documents: [],
                pendingRequirements: [],
                pendingNotifications: [],
                hasBlockingReacceptance: false,
                hasDeclinedRequiredContract: false,
              },
              acceptances: [],
            },
          }),
        },
        {
          match: (u) => u.includes("/api/legal/consent"),
          handle: (_u, init) => {
            const body = JSON.parse(String(init?.body));
            attempts.push(body);
            return serverFails ? { status: 503, body: {} } : { status: 200, body: { ok: true } };
          },
        },
      ])
    );

    await renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Accept all" }));
    await screen.findByRole("button", { name: "Retry" }, { timeout: 7000 });

    // Recovery: the user retries the failed "Accept all" — it must not turn
    // into "Only necessary" (which would withdraw what they asked to grant).
    localWriteFails = false;
    serverFails = false;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull()
    );
    expect(attempts.every((b) => b.action === "grant")).toBe(true);
    expect(attempts[attempts.length - 1].purposes?.slice().sort()).toEqual([
      "ANALYTICS",
      "OPTIONAL_TRACKING",
    ]);
  });

  it("Accept all grants both purposes (one batched write) and closes", async () => {
    const consentBodies: Array<{ purpose?: string; action: string; purposes?: string[] }> = [];
    vi.stubGlobal(
      "fetch",
      makeFetch([
        { match: (u) => u.includes("/api/legal/status"), handle: () => ({ status: 401, body: {} }) },
        {
          match: (u) => u.includes("/api/legal/consent"),
          handle: (_u, init) => {
            consentBodies.push(JSON.parse(String(init?.body)));
            return { status: 200, body: { ok: true } };
          },
        },
      ])
    );

    await renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Accept all" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull()
    );
    await waitFor(() => expect(consentBodies).toHaveLength(1));
    expect(consentBodies[0].action).toBe("grant");
    expect(consentBodies[0].purposes?.slice().sort()).toEqual(["ANALYTICS", "OPTIONAL_TRACKING"]);
  });

  it("Only necessary records explicit DENIED for undecided purposes and closes — never touches documents", async () => {
    const consentBodies: Array<{ purpose: string; action: string }> = [];
    const rejectBodies: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      makeFetch([
        { match: (u) => u.includes("/api/legal/status"), handle: () => ({ status: 401, body: {} }) },
        {
          match: (u) => u.includes("/api/legal/consent"),
          handle: (_u, init) => {
            consentBodies.push(JSON.parse(String(init?.body)));
            return { status: 200, body: { ok: true } };
          },
        },
        {
          match: (u) => u.includes("/api/legal/reject"),
          handle: (_u, init) => {
            rejectBodies.push(init?.body);
            return { status: 200, body: { ok: true } };
          },
        },
      ])
    );

    await renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Only necessary" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull()
    );
    expect(rejectBodies).toHaveLength(0);
    expect(consentBodies).toHaveLength(2);
    expect(consentBodies.map((b) => b.action).sort()).toEqual(["deny", "deny"]);
    expect(consentBodies.map((b) => b.purpose).sort()).toEqual(["ANALYTICS", "OPTIONAL_TRACKING"]);
    const analytics = JSON.parse(window.localStorage.getItem("getnayi-consent:ANALYTICS") ?? "{}");
    expect(analytics.state).toBe("declined");
    expect(typeof analytics.timestamp).toBe("string");
    const replay = JSON.parse(window.localStorage.getItem("getnayi-consent:OPTIONAL_TRACKING") ?? "{}");
    expect(replay.state).toBe("declined");
  });

  it("Only necessary with required policies pending still records denials and closes — the dialog is not an accept-wall", async () => {
    const consentBodies: Array<{ purpose: string; action: string }> = [];
    vi.stubGlobal(
      "fetch",
      makeFetch([
        statusRoute([blockingDoc]),
        {
          match: (u) => u.includes("/api/legal/consent"),
          handle: (_u, init) => {
            consentBodies.push(JSON.parse(String(init?.body)));
            return { status: 200, body: { ok: true } };
          },
        },
      ])
    );

    await renderDialog();
    // The pending contract is never surfaced in this dialog.
    expect(screen.queryByText("Policies to accept")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Only necessary" }));

    await waitFor(() => expect(consentBodies).toHaveLength(2));
    expect(consentBodies.map((b) => b.action).sort()).toEqual(["deny", "deny"]);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull()
    );
  });

  it("hides while a blocking policy re-acceptance is pending (PolicyUpdateManager owns it)", async () => {
    vi.stubGlobal(
      "fetch",
      makeFetch([
        {
          match: (u) => u.includes("/api/legal/status"),
          handle: () => ({
            status: 200,
            body: {
              status: {
                documents: [blockingDoc],
                pendingRequirements: [{ id: "r1" }],
                pendingNotifications: [],
                hasBlockingReacceptance: true,
              },
              acceptances: [],
            },
          }),
        },
        consentRoute(),
      ])
    );

    render(
      <ConsentProvider>
        <div />
      </ConsentProvider>
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1200));
    });
    expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull();
  });

  it("treats unrecorded purposes as declined once a consent record exists — no dialog spam for decided users", async () => {
    vi.stubGlobal(
      "fetch",
      makeFetch([
        statusRoute([]),
        consentRoute([{ purpose: "ANALYTICS", status: "GRANTED" }]),
      ])
    );

    render(
      <ConsentProvider>
        <div />
      </ConsentProvider>
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1400));
    });
    expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull();
  });

  it("keeps the dialog for a logged-in user whose consent record is empty (never asked)", async () => {
    vi.stubGlobal(
      "fetch",
      makeFetch([statusRoute([]), consentRoute([])])
    );

    render(
      <ConsentProvider>
        <div />
      </ConsentProvider>
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1400));
    });
    expect(screen.getByRole("dialog", { name: "Your privacy choices" })).toBeTruthy();
  });

  it("issues exactly one status request when the dialog and the update manager mount together", async () => {
    vi.stubGlobal("fetch", makeFetch([statusRoute([]), consentRoute()]));

    render(
      <ConsentProvider>
        <PolicyUpdateManager />
      </ConsentProvider>
    );
    await screen.findByRole("button", { name: "Accept all" }, { timeout: 4000 });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    const fetchMock = global.fetch as ReturnType<typeof vi.fn>;
    const statusCalls = fetchMock.mock.calls.filter((call) =>
      String(call[0]).includes("/api/legal/status")
    );
    expect(statusCalls).toHaveLength(1);
  });

  it("reads legal status from the provider instead of fetching it per mount", async () => {
    const fetchSpy = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
      async () => ({ ok: false, status: 404, json: async () => ({}) } as Response)
    );
    vi.stubGlobal("fetch", fetchSpy);

    const value: ConsentContextValue & { legalStatus: StatusPayload | undefined } = {
      states: { ANALYTICS: "unknown", OPTIONAL_TRACKING: "unknown" },
      policyVersion: null,
      isMinor: false,
      decide: vi.fn(),
      setPurpose: vi.fn(),
      syncLocal: vi.fn(),
      awaitServerPersist: async () => true,
      persistServer: async () => true,
      trackPersist: () => {},
      legalStatus: {
        status: {
          documents: [blockingDoc],
          pendingRequirements: [],
          pendingNotifications: [],
          hasBlockingReacceptance: false,
          hasDeclinedRequiredContract: false,
        },
      },
    };

    render(
      <ConsentContext.Provider value={value}>
        <PreferencesDialog />
      </ConsentContext.Provider>
    );

    await screen.findByRole("button", { name: "Accept all" }, { timeout: 4000 });
    // Documents never surface in this dialog — only tracking controls.
    expect(screen.queryByText("Policies to accept")).toBeNull();
    expect(screen.getByRole("switch", { name: "Analytics" })).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Session replay" })).toBeTruthy();

    const statusCalls = fetchSpy.mock.calls.filter((call) =>
      String(call[0]).includes("/api/legal/status")
    );
    expect(statusCalls).toHaveLength(0);
  });

  it("Escape dismisses a tracking-only dialog without recording consent", async () => {
    vi.stubGlobal(
      "fetch",
      makeFetch([
        { match: (u) => u.includes("/api/legal/status"), handle: () => ({ status: 401, body: {} }) },
        consentRoute(),
      ])
    );

    const dialog = await renderDialog();
    pressEscape(dialog);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull()
    );
    expect(window.localStorage.getItem("getnayi-consent:ANALYTICS")).toBeNull();
    expect(window.localStorage.getItem("getnayi-consent:OPTIONAL_TRACKING")).toBeNull();
  });

  it("Escape dismisses even when a required policy is pending — no accept-wall here", async () => {
    vi.stubGlobal("fetch", makeFetch([statusRoute([blockingDoc]), consentRoute()]));

    const dialog = await renderDialog();
    expect(screen.queryByText("Policies to accept")).toBeNull();
    pressEscape(dialog);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull();
  });

  it("backdrop click dismisses a tracking-only dialog without recording consent", async () => {
    vi.stubGlobal(
      "fetch",
      makeFetch([
        { match: (u) => u.includes("/api/legal/status"), handle: () => ({ status: 401, body: {} }) },
        consentRoute(),
      ])
    );

    await renderDialog();
    const dialog = document.querySelector("dialog.lg-consent");
    expect(dialog).toBeTruthy();
    // Native <dialog> renders its scrim in the top layer (::backdrop), so the
    // dialog element itself is the click target when the scrim is clicked: a
    // click whose target is the dialog, not one of its children.
    fireEvent.click(dialog as Element);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull()
    );
    expect(window.localStorage.getItem("getnayi-consent:ANALYTICS")).toBeNull();
  });

  it("a backdrop is always rendered, even when a blocking policy is pending", async () => {
    vi.stubGlobal("fetch", makeFetch([statusRoute([blockingDoc]), consentRoute()]));

    await renderDialog();
    // The scrim is native ::backdrop, so what must always exist is the dialog
    // element carrying the .lg-consent styles (and therefore the ::backdrop).
    const dialog = document.querySelector("dialog.lg-consent");
    expect(dialog).toBeTruthy();
  });

  it("focus is restored to the triggering control on dismiss", async () => {
    vi.stubGlobal(
      "fetch",
      makeFetch([
        { match: (u) => u.includes("/api/legal/status"), handle: () => ({ status: 401, body: {} }) },
        consentRoute(),
      ])
    );

    const opener = document.createElement("button");
    opener.textContent = "Opener";
    document.body.appendChild(opener);
    opener.focus();

    const dialog = await renderDialog();
    expect(document.activeElement).not.toBe(opener);

    pressEscape(dialog);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull()
    );
    // Focus restore happens synchronously in the effect teardown.
    await waitFor(() => expect(document.activeElement).toBe(opener));
    document.body.removeChild(opener);
  });

  it("does not re-ask a declined required contract; shows the decline banner instead", async () => {
    const rejectedDoc = { ...blockingDoc, status: "REJECTED" };
    const now = new Date().toISOString();
    window.localStorage.setItem(
      "getnayi-consent:ANALYTICS",
      JSON.stringify({ state: "declined", timestamp: now, policyVersion: null })
    );
    window.localStorage.setItem(
      "getnayi-consent:OPTIONAL_TRACKING",
      JSON.stringify({ state: "declined", timestamp: now, policyVersion: null })
    );
    vi.stubGlobal(
      "fetch",
      makeFetch([
        {
          match: (u) => u.includes("/api/legal/status"),
          handle: () => ({
            status: 200,
            body: {
              status: {
                documents: [rejectedDoc],
                pendingRequirements: [],
                pendingNotifications: [],
                hasBlockingReacceptance: false,
                hasDeclinedRequiredContract: true,
              },
              acceptances: [],
            },
          }),
        },
        consentRoute(),
      ])
    );

    render(
      <ConsentProvider>
        <div />
      </ConsentProvider>
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1400));
    });
    expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull();
    const banner = screen.getByRole("status");
    expect(banner).toBeTruthy();
    const review = banner.querySelector('a[href="/settings/legal/consent"]');
    expect(review).toBeTruthy();
    expect(banner.querySelector('a[href="/settings/account"]')).toBeTruthy();
  });

  it("shows a storage-failure notice when localStorage cannot persist", async () => {
    vi.stubGlobal(
      "fetch",
      makeFetch([
        { match: (u) => u.includes("/api/legal/status"), handle: () => ({ status: 401, body: {} }) },
        consentRoute(),
      ])
    );
    vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
      throw new DOMException("quota", "QuotaExceededError");
    });

    await renderDialog();
    document.cookie = "gn_authed=; Max-Age=-1";
    fireEvent.click(screen.getByRole("button", { name: "Accept all" }));
    await screen.findByRole("status");
    expect(screen.getByText(/applies only for this session/)).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Your privacy choices" })).toBeTruthy();
  });

  it("shows the authenticated account notice when localStorage fails but server save succeeds", async () => {
    vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
      throw new DOMException("quota", "QuotaExceededError");
    });
    vi.stubGlobal(
      "fetch",
      makeFetch([
        { match: (u) => u.includes("/api/legal/status"), handle: () => ({ status: 200, body: { status: { documents: [], pendingRequirements: [], pendingNotifications: [], hasBlockingReacceptance: false }, acceptances: [] } }) },
        { match: (u) => u.includes("/api/legal/consent"), handle: () => ({ status: 200, body: { ok: true } }) },
      ])
    );

    await renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Accept all" }));
    await screen.findByText(/saved to your account/);
    expect(screen.getByText(/could not be stored on this device/)).toBeTruthy();
  });

  it("shows the disabled-tracking notice when both local and server persistence fail", async () => {
    vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
      throw new DOMException("quota", "QuotaExceededError");
    });
    vi.stubGlobal(
      "fetch",
      makeFetch([
        { match: (u) => u.includes("/api/legal/status"), handle: () => ({ status: 200, body: { status: { documents: [], pendingRequirements: [], pendingNotifications: [], hasBlockingReacceptance: false }, acceptances: [] } }) },
        { match: (u) => u.includes("/api/legal/consent"), handle: () => ({ status: 403, body: { error: "forbidden" } }) },
      ])
    );

    await renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Accept all" }));
    await screen.findByText(/Optional tracking remains disabled/, {}, { timeout: 7000 });
    expect(screen.getByRole("dialog", { name: "Your privacy choices" })).toBeTruthy();
  });
});
