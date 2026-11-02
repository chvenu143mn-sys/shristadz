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
    expect(screen.getByRole("button", { name: "Only necessary" })).toBeTruthy();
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
      decide: vi.fn(),
      setPurpose: vi.fn(),
      syncLocal: vi.fn(),
      legalStatus: {
        status: {
          documents: [blockingDoc],
          pendingRequirements: [],
          pendingNotifications: [],
          hasBlockingReacceptance: false,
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
});
