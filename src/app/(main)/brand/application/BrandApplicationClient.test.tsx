import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { pushMock, replaceMock, trackEventMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  replaceMock: vi.fn(),
  trackEventMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, back: vi.fn() }),
}));

vi.mock("@/hooks/useBack", () => ({ useBack: () => vi.fn() }));

vi.mock("@/services/analytics", () => ({ trackEvent: trackEventMock }));

import { BrandApplicationClient } from "./BrandApplicationClient";

const FIELD_LABELS = ["Brand name", "Website", "Category", "Contact email", "Pitch"];

type FetchReply = { ok: boolean; status: number; json: () => Promise<unknown> };

const fetchMock = vi.fn(
  async (url: unknown, init?: RequestInit): Promise<FetchReply> => {
    if (String(url) === "/api/brand/application" && init?.method === "POST") {
      return {
        ok: true,
        status: 201,
        json: async () => ({ application: { status: "PENDING", createdAt: "2026-10-06" } }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ categories: [{ id: "c1", name: "Beauty" }] }),
    };
  }
);

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => {
  fetchMock.mockClear();
  pushMock.mockClear();
  replaceMock.mockClear();
  trackEventMock.mockClear();
  vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("BrandApplicationClient intro", () => {
  it("intro shows the five fields with a prefilled contact email after Start application", async () => {
    render(<BrandApplicationClient view="intro" application={null} email="ravi@example.com" />);

    expect(screen.getByRole("heading", { level: 1, name: "Become a Brand on Getnayi" })).toBeInTheDocument();
    expect(screen.getByText(/we review every application/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Start application" }));
    await flush();

    expect(replaceMock).toHaveBeenCalledWith("/brand/application?view=form");
    for (const label of FIELD_LABELS) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect((screen.getByLabelText("Contact email") as HTMLInputElement).value).toBe("ravi@example.com");
    expect(screen.getAllByRole("option").length).toBeGreaterThan(1);
    expect(fetchMock.mock.calls.map(([u]) => String(u))).toContain("/api/categories");
  });
});

describe("BrandApplicationClient submit", () => {
  it("submit posts exactly the five fields, tracks brand_application_submitted (no PII), shows Pending", async () => {
    render(<BrandApplicationClient view="form" application={null} email="ravi@example.com" />);
    await flush();

    fireEvent.change(screen.getByLabelText("Brand name"), { target: { value: "Zara Home" } });
    fireEvent.change(screen.getByLabelText("Website"), { target: { value: "zarahome.com" } });
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "Beauty" } });
    fireEvent.change(screen.getByLabelText("Contact email"), { target: { value: "brand@zarahome.com" } });
    fireEvent.change(screen.getByLabelText("Pitch"), {
      target: { value: "Handloom decor for small Indian homes." },
    });

    fireEvent.click(screen.getByRole("button", { name: "Submit application" }));
    await screen.findByText("Pending review");

    const post = fetchMock.mock.calls.find(
      ([url, init]) => String(url) === "/api/brand/application" && init?.method === "POST"
    );
    expect(post).toBeTruthy();
    const body = JSON.parse(String((post?.[1] as RequestInit).body));
    expect(Object.keys(body)).toEqual(["brandName", "website", "category", "contactEmail", "pitch"]);
    expect(body.category).toBe("Beauty");

    expect(trackEventMock).toHaveBeenCalledTimes(1);
    expect(trackEventMock).toHaveBeenCalledWith({ name: "brand_application_submitted", properties: {} });
    const tracked = trackEventMock.mock.calls[0][0] as { name: string; properties: Record<string, unknown> };
    expect(JSON.stringify(tracked.properties ?? {})).not.toContain("brand@zarahome.com");

    expect(screen.getByText("Pending review")).toBeInTheDocument();
    expect(screen.getByText("Zara Home")).toBeInTheDocument();
    expect(screen.getByText(/you'll get an email within a few days/i)).toBeInTheDocument();
    expect(screen.queryByLabelText("Brand name")).toBeNull();
    expect(replaceMock).toHaveBeenCalledWith("/brand/application");
  });
});

describe("BrandApplicationClient needs changes", () => {
  it("needs-changes renders rejectionReason above the prefilled form", async () => {
    render(
      <BrandApplicationClient
        view="needs-changes"
        application={{
          status: "REJECTED",
          rejectionReason: "Add a real website and sharpen the pitch.",
          brandName: "Zara Home",
          website: "zarahome.com",
          category: "Home",
          contactEmail: "brand@zarahome.com",
          pitch: "Handloom decor for small Indian homes.",
          createdAt: "2026-10-01",
        }}
        email="ravi@example.com"
      />
    );
    await flush();

    expect(screen.getByRole("heading", { level: 1, name: "Needs changes" })).toBeInTheDocument();

    const reason = screen.getByText("Add a real website and sharpen the pitch.");
    const submit = screen.getByRole("button", { name: "Submit application" });
    const form = submit.closest("form");
    expect(form).not.toBeNull();
    expect(reason.compareDocumentPosition(form as HTMLFormElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect((screen.getByLabelText("Brand name") as HTMLInputElement).value).toBe("Zara Home");
    expect((screen.getByLabelText("Website") as HTMLInputElement).value).toBe("zarahome.com");
    expect((screen.getByLabelText("Category") as HTMLSelectElement).value).toBe("Home");
    expect((screen.getByLabelText("Contact email") as HTMLInputElement).value).toBe("brand@zarahome.com");
    expect((screen.getByLabelText("Pitch") as HTMLTextAreaElement).value).toBe(
      "Handloom decor for small Indian homes."
    );
  });
});

describe("BrandApplicationClient approved holding", () => {
  const approvedProps = {
    view: "approved" as const,
    application: null,
    email: "ravi@example.com",
    initial: {
      brandRow: {
        state: "APPROVED_HOLDING",
        label: "Approved — Complete your brand profile",
        href: "/brand/application",
      },
      creatorCapability: false,
    },
  };

  it("approved holding shows the SP4 promise and ships NO /brand studio link", () => {
    render(<BrandApplicationClient {...approvedProps} />);

    expect(screen.getByText(/arriving next/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Approved — Complete your brand profile" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /studio/i })).toBeNull();

    const offRouteLinks = screen
      .queryAllByRole("link")
      .map((link) => link.getAttribute("href") ?? "")
      .filter((href) => href.startsWith("/brand/") && href !== "/brand/application");
    expect(offRouteLinks).toEqual([]);
    expect(screen.queryByRole("button", { name: "Start application" })).toBeNull();
    expect(screen.queryByLabelText("Brand name")).toBeNull();
  });

  it("links to the creator workspace only while the converted creator keeps capability", () => {
    const { unmount } = render(
      <BrandApplicationClient {...approvedProps} initial={{ ...approvedProps.initial, creatorCapability: true }} />
    );
    expect(screen.getByRole("link", { name: /creator workspace/i })).toHaveAttribute(
      "href",
      "/creator/workspace"
    );

    unmount();
    render(<BrandApplicationClient {...approvedProps} />);
    expect(screen.queryByRole("link", { name: /creator workspace/i })).toBeNull();
  });
});
