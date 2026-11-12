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

describe("PreferencesDialog", () => {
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

  it("renders a tracking-only dialog for a guest with a close button and no policy list", async () => {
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
    expect(screen.getByRole("button", { name: "Reject all" })).toBeTruthy();
    expect(screen.queryByText("Policies to accept")).toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
  });

  it("keeps Save disabled until the required policy is ticked, then saves acceptances and consent", async () => {
    const acceptBodies: Array<{ documentId: string; source: string; acceptanceMethod: string }> = [];
    vi.stubGlobal(
      "fetch",
      makeFetch([
        statusRoute([blockingDoc]),
        consentRoute(),
        {
          match: (u) => u.includes("/api/legal/accept"),
          handle: (_u, init) => {
            acceptBodies.push(JSON.parse(String(init?.body)));
            return { status: 200, body: { ok: true } };
          },
        },
      ])
    );

    await renderDialog();
    await screen.findByText("Policies to accept");

    const save = screen.getByRole("button", { name: "Save choices" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    fireEvent.click(screen.getByRole("checkbox", { name: /Terms of Service/ }));
    await waitFor(() =>
      expect((screen.getByRole("button", { name: "Save choices" }) as HTMLButtonElement).disabled).toBe(false)
    );

    fireEvent.click(screen.getByRole("button", { name: "Save choices" }));

    await waitFor(() => expect(acceptBodies).toHaveLength(1));
    expect(acceptBodies[0]).toMatchObject({
      documentId: "d-terms",
      versionId: "v-terms",
      source: "POPUP",
      acceptanceMethod: "BUTTON",
    });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull()
    );
  });

  it("stays open with an error when an acceptance fails, then recovers on retry", async () => {
    let attempt = 0;
    vi.stubGlobal(
      "fetch",
      makeFetch([
        statusRoute([blockingDoc]),
        consentRoute(),
        {
          match: (u) => u.includes("/api/legal/accept"),
          handle: () => {
            attempt += 1;
            return attempt === 1
              ? { status: 500, body: { error: "Could not record" } }
              : { status: 200, body: { ok: true } };
          },
        },
      ])
    );

    await renderDialog();
    await screen.findByText("Policies to accept");

    fireEvent.click(screen.getByRole("button", { name: "Accept all" }));
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.getByRole("dialog", { name: "Your privacy choices" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Accept all" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull()
    );
    expect(attempt).toBe(2);
  });

  it("hides Save while a blocking policy re-acceptance is pending", async () => {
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

  it("treats unrecorded purposes as declined once a consent record exists  -  no dialog spam for decided users", async () => {
    // The withdraw path stores absence on the server (rows are deleted), so a
    // user who explicitly chose "analytics yes / replay no" reads back as one
    // GRANTED row + no OPTIONAL_TRACKING row. A consent record existing at all
    // means the user has been through the decision  -  unrecorded purposes are
    // the opt-out default, not "never asked".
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
    expect(screen.getByText("Policies to accept")).toBeInTheDocument();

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

    await renderDialog();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull()
    );
    expect(window.localStorage.getItem("getnayi-consent:ANALYTICS")).toBeNull();
    expect(window.localStorage.getItem("getnayi-consent:OPTIONAL_TRACKING")).toBeNull();
  });

  it("Escape does NOT dismiss when a blocking legal document is pending", async () => {
    vi.stubGlobal("fetch", makeFetch([statusRoute([blockingDoc]), consentRoute()]));

    await renderDialog();
    await screen.findByText("Policies to accept");
    fireEvent.keyDown(document, { key: "Escape" });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.getByRole("dialog", { name: "Your privacy choices" })).toBeTruthy();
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
    const backdrop = document.querySelector(".lg-consentBackdrop");
    expect(backdrop).toBeTruthy();
    fireEvent.click(backdrop as Element);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull()
    );
    expect(window.localStorage.getItem("getnayi-consent:ANALYTICS")).toBeNull();
  });

  it("no backdrop is rendered when a blocking legal document is pending", async () => {
    vi.stubGlobal("fetch", makeFetch([statusRoute([blockingDoc]), consentRoute()]));

    await renderDialog();
    await screen.findByText("Policies to accept");
    expect(document.querySelector(".lg-consentBackdrop")).toBeNull();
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

    await renderDialog();
    expect(document.activeElement).not.toBe(opener);

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull()
    );
    expect(document.activeElement).toBe(opener);
    document.body.removeChild(opener);
  });

  it("Reject all records explicit DENIED for undecided purposes and never touches documents", async () => {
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
    fireEvent.click(screen.getByRole("button", { name: "Reject all" }));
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
    expect(analytics.policyVersion).toBeNull();
    const replay = JSON.parse(window.localStorage.getItem("getnayi-consent:OPTIONAL_TRACKING") ?? "{}");
    expect(replay.state).toBe("declined");
    expect(typeof replay.timestamp).toBe("string");
  });

  it("Reject all with required policies pending records denials and keeps the wall with a clear note", async () => {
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
    await screen.findByText("Policies to accept");
    fireEvent.click(screen.getByRole("button", { name: "Reject all" }));

    // Denials are recorded server-side even when local storage succeeds.
    await waitFor(() => expect(consentBodies).toHaveLength(2));
    expect(consentBodies.map((b) => b.action).sort()).toEqual(["deny", "deny"]);

    // The mandatory acceptance wall stays, and the dialog says why.
    expect(screen.getByRole("dialog", { name: "Your privacy choices" })).toBeTruthy();
    await screen.findByText(/You still need to accept the required policies/);
  });

  it("does not re-ask a declined required contract; shows the decline banner instead", async () => {    const rejectedDoc = { ...blockingDoc, status: "REJECTED" };
    // Tracking is already decided, so only the declined contract could trigger
    // the dialog — it must not (banner carries the next step instead).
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

  it("does not trap the user when the only blocking contract was declined", async () => {
    const rejectedDoc = { ...blockingDoc, status: "REJECTED" };
    vi.stubGlobal("fetch", makeFetch([statusRoute([rejectedDoc]), consentRoute()]));

    // Tracking is undecided, so the dialog legitimately shows for tracking
    // choices — but the declined contract must not disable dismissal.
    await renderDialog();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Your privacy choices" })).toBeNull()
    );
  });

  it("renders notices as an informational review list with an Acknowledge action", async () => {
    const noticeDoc = {
      documentId: "d-privacy",
      slug: "privacy-policy",
      title: "Privacy Policy",
      isRequired: true,
      requiresAcceptance: true,
      latestVersionId: "v-privacy",
      latestVersion: "2.1",
      category: "NOTICE",
      status: "NOT_ACCEPTED",
    };
    const noticeBodies: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      makeFetch([
        statusRoute([noticeDoc]),
        consentRoute(),
        {
          match: (u) => u.includes("/api/legal/notice"),
          handle: (_u, init) => {
            noticeBodies.push(JSON.parse(String(init?.body)));
            return { status: 200, body: { ok: true } };
          },
        },
      ])
    );

    await renderDialog();
    // Notices are shown but never block: the dialog can be dismissed.
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
    expect(screen.getByText("Please review")).toBeTruthy();
    expect(screen.queryByText("Policies to accept")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Acknowledge" }));
    await waitFor(() => expect(noticeBodies).toHaveLength(1));
    expect(noticeBodies[0]).toMatchObject({
      documentId: "d-privacy",
      versionId: "v-privacy",
      source: "POPUP",
      acceptanceMethod: "BUTTON",
    });
    await waitFor(() => expect(screen.queryByRole("button", { name: "Acknowledge" })).toBeNull());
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
    // This case is a guest: clear the session marker the suite's beforeEach sets.
    document.cookie = "gn_authed=; Max-Age=-1";
    fireEvent.click(screen.getByRole("button", { name: "Accept all" }));
    await screen.findByRole("status");
    expect(screen.getByText(/applies only for this session/)).toBeTruthy();
    // Dialog stays open so the limitation is actionable, not silently dropped.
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
    // Session marker is set by beforeEach → treated as authenticated.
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
