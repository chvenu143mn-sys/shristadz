import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

const FAILED_COPY = "We couldn't save your acceptance. Your changes weren't recorded.";
const OFFLINE_COPY = "You're offline - connect to the internet to accept and continue.";

const statusRoute = (): Route => ({
  match: (u) => u.includes("/api/legal/status"),
  handle: () => ({
    status: 200,
    body: {
      status: {
        documents: [],
        pendingRequirements: [
          {
            id: "r-privacy",
            versionId: "v-privacy-21",
            documentId: "d-privacy",
            slug: "privacy-policy",
            title: "Privacy Policy",
            version: "2.1",
            changeSeverity: "MATERIAL",
            status: "PENDING",
            createdAt: "2026-10-05T00:00:00.000Z",
          },
        ],
        pendingNotifications: [],
        hasBlockingReacceptance: true,
      },
      acceptances: [],
    },
  }),
});

async function renderAndAccept() {
  render(
    <ConsentProvider>
      <PolicyUpdateManager />
    </ConsentProvider>
  );
  const accept = await screen.findByRole(
    "button",
    { name: "I understand and accept" },
    { timeout: 4000 }
  );
  fireEvent.click(accept);
  return accept;
}

describe("PolicyUpdateManager", () => {
  beforeEach(() => {
    document.cookie = "gn_authed=1";
  });

  afterEach(() => {
    cleanup();
    Object.defineProperty(window.navigator, "onLine", { value: true, configurable: true });
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("shows a failure message with a Retry button when the acceptance request fails", async () => {
    vi.stubGlobal(
      "fetch",
      makeFetch([
        statusRoute(),
        {
          match: (u) => u.includes("/api/legal/accept"),
          handle: () => ({ status: 500, body: { error: "Could not record" } }),
        },
      ])
    );

    await renderAndAccept();

    expect(await screen.findByText(FAILED_COPY)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("closes the overlay after a successful retry", async () => {
    let attempts = 0;
    vi.stubGlobal(
      "fetch",
      makeFetch([
        statusRoute(),
        {
          match: (u) => u.includes("/api/legal/accept"),
          handle: () => {
            attempts += 1;
            return attempts === 1
              ? { status: 500, body: { error: "Could not record" } }
              : { status: 200, body: { ok: true } };
          },
        },
      ])
    );

    await renderAndAccept();
    expect(await screen.findByText(FAILED_COPY)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(attempts).toBe(2);
  });

  it("shows the offline message when the acceptance fails while offline", async () => {
    Object.defineProperty(window.navigator, "onLine", { value: false, configurable: true });
    vi.stubGlobal(
      "fetch",
      makeFetch([
        statusRoute(),
        {
          match: (u) => u.includes("/api/legal/accept"),
          handle: () => ({ status: 500, body: { error: "Could not record" } }),
        },
      ])
    );

    await renderAndAccept();

    expect(await screen.findByText(OFFLINE_COPY)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("drops a version the server ruled unacceptable instead of offering a Retry that can never succeed", async () => {
    vi.stubGlobal(
      "fetch",
      makeFetch([
        statusRoute(),
        {
          match: (u) => u.includes("/api/legal/accept"),
          handle: () => ({
            status: 409,
            body: { error: "That version is no longer open for acceptance", code: "VERSION_NOT_IN_EFFECT" },
          }),
        },
      ])
    );

    await renderAndAccept();

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.queryByText(FAILED_COPY)).toBeNull();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("routes notice reacceptance items to the notice endpoint", async () => {
    const noticeStatus = (): Route => ({
      match: (u) => u.includes("/api/legal/status"),
      handle: () => ({
        status: 200,
        body: {
          status: {
            documents: [],
            pendingRequirements: [
              {
                id: "r-privacy",
                versionId: "v-privacy-21",
                documentId: "d-privacy",
                slug: "privacy-policy",
                title: "Privacy Policy",
                category: "NOTICE",
                version: "2.1",
                changeSeverity: "MATERIAL",
                status: "PENDING",
                createdAt: "2026-10-05T00:00:00.000Z",
              },
            ],
            pendingNotifications: [],
            hasBlockingReacceptance: false,
          },
          acceptances: [],
        },
      }),
    });
    const noticeBodies: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      makeFetch([
        noticeStatus(),
        {
          match: (u) => u.includes("/api/legal/notice"),
          handle: (_u, init) => {
            noticeBodies.push(init?.body);
            return { status: 200, body: { ok: true } };
          },
        },
      ])
    );

    await renderAndAccept();

    await waitFor(() => expect(noticeBodies).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("advances to the next pending update when one version is ruled unacceptable", async () => {
    const twoItemStatus = (): Route => ({
      match: (u) => u.includes("/api/legal/status"),
      handle: () => ({
        status: 200,
        body: {
          status: {
            documents: [],
            pendingRequirements: [
              {
                id: "r-stale",
                versionId: "v-stale",
                documentId: "d-privacy",
                slug: "privacy-policy",
                title: "Privacy Policy",
                version: "2.0",
                changeSeverity: "MATERIAL",
                status: "PENDING",
                createdAt: "2026-10-01T00:00:00.000Z",
              },
              {
                id: "r-current",
                versionId: "v-terms",
                documentId: "d-terms",
                slug: "terms",
                title: "Terms of Service",
                version: "1.4",
                changeSeverity: "MINOR",
                status: "PENDING",
                createdAt: "2026-10-06T00:00:00.000Z",
              },
            ],
            pendingNotifications: [],
            hasBlockingReacceptance: true,
          },
          acceptances: [],
        },
      }),
    });

    vi.stubGlobal(
      "fetch",
      makeFetch([
        twoItemStatus(),
        {
          match: (u) => u.includes("/api/legal/accept"),
          handle: () => ({ status: 409, body: { error: "Stale", code: "VERSION_NOT_IN_EFFECT" } }),
        },
      ])
    );

    await renderAndAccept();

    await waitFor(() => expect(screen.getByText("Terms of Service")).toBeInTheDocument());
    expect(screen.queryByText("Privacy Policy")).toBeNull();
    expect(screen.queryByText(FAILED_COPY)).toBeNull();
  });
});
