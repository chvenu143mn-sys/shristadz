import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { pushMock, replaceMock, trackEventMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  replaceMock: vi.fn(),
  trackEventMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, back: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/hooks/useBack", () => ({ useBack: () => vi.fn() }));

vi.mock("@/services/analytics", () => ({ trackEvent: trackEventMock }));

import { BrandApplicationClient, type BrandPathState } from "./BrandApplicationClient";

const FIELD_LABELS = ["Brand name", "Website", "Category", "Contact email", "Pitch"];

type FetchReply = {
  ok: boolean;
  status: number;
  headers?: { get: (name: string) => string | null };
  json: () => Promise<unknown>;
};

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

describe("BrandApplicationClient error paths", () => {
  async function fillValidForm() {
    fireEvent.change(screen.getByLabelText("Brand name"), { target: { value: "Zara Home" } });
    fireEvent.change(screen.getByLabelText("Website"), { target: { value: "zarahome.com" } });
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "Beauty" } });
    fireEvent.change(screen.getByLabelText("Contact email"), { target: { value: "brand@zarahome.com" } });
    fireEvent.change(screen.getByLabelText("Pitch"), {
      target: { value: "Handloom decor for small Indian homes." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit application" }));
  }

  it("shows the rate-limit line with a concrete retry time when the server sends Retry-After", async () => {
    const limitedFetch = vi.fn(
      async (url: unknown, init?: RequestInit): Promise<FetchReply> => {
        if (String(url) === "/api/brand/application" && init?.method === "POST") {
          return {
            ok: false,
            status: 429,
            headers: { get: (name: string) => (name === "Retry-After" ? "3600" : null) },
            json: async () => ({
              error: { code: "RATE_LIMITED", message: "Too many applications, try again later" },
            }),
          };
        }
        return { ok: true, status: 200, json: async () => ({ categories: [] }) };
      }
    );
    vi.stubGlobal("fetch", limitedFetch as unknown as typeof fetch);

    render(<BrandApplicationClient view="form" application={null} email="ravi@example.com" />);
    await flush();
    await fillValidForm();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "You've reached the limit  -  try again after the date shown"
    );
    expect(alert.textContent).toMatch(/\d{1,2} [A-Za-z]{3} \d{4}, \d{2}:\d{2}/);
    expect(screen.getByRole("heading", { level: 1, name: "Brand application" })).toBeInTheDocument();
  });

  it("shows the server message when a 429 arrives without Retry-After", async () => {
    const headerlessFetch = vi.fn(
      async (url: unknown, init?: RequestInit): Promise<FetchReply> => {
        if (String(url) === "/api/brand/application" && init?.method === "POST") {
          return {
            ok: false,
            status: 429,
            json: async () => ({
              error: { code: "RATE_LIMITED", message: "Too many applications, try again later" },
            }),
          };
        }
        return { ok: true, status: 200, json: async () => ({ categories: [] }) };
      }
    );
    vi.stubGlobal("fetch", headerlessFetch as unknown as typeof fetch);

    render(<BrandApplicationClient view="form" application={null} email="ravi@example.com" />);
    await flush();
    await fillValidForm();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Too many applications, try again later");
    expect(alert.textContent).not.toContain("date shown");
  });

  it("reads the plain-string 409 body and the object-shaped body verbatim", async () => {
    let posts = 0;
    const shapedFetch = vi.fn(
      async (url: unknown, init?: RequestInit): Promise<FetchReply> => {
        if (String(url) === "/api/brand/application" && init?.method === "POST") {
          posts += 1;
          if (posts === 1) {
            return {
              ok: false,
              status: 409,
              json: async () => ({ error: "An application is already in progress" }),
            };
          }
          return {
            ok: false,
            status: 400,
            json: async () => ({
              error: { code: "NOT_ELIGIBLE", message: "You are not eligible yet" },
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ categories: [{ id: "c1", name: "Beauty" }] }),
        };
      }
    );
    vi.stubGlobal("fetch", shapedFetch as unknown as typeof fetch);

    render(<BrandApplicationClient view="form" application={null} email="ravi@example.com" />);
    await flush();
    await fillValidForm();

    expect(await screen.findByText("An application is already in progress")).toBeInTheDocument();

    await fillValidForm();
    expect(await screen.findByText("You are not eligible yet")).toBeInTheDocument();
    expect(screen.queryByText(/couldn't submit your application/i)).toBeNull();
  });

  it("keeps the fallback category options when /api/categories fails", async () => {
    const failingFetch = vi.fn(async (url: unknown): Promise<FetchReply> => {
      if (String(url) === "/api/categories") {
        return { ok: false, status: 500, json: async () => ({}) };
      }
      return { ok: true, status: 201, json: async () => ({ application: { status: "PENDING" } }) };
    });
    vi.stubGlobal("fetch", failingFetch as unknown as typeof fetch);

    render(<BrandApplicationClient view="form" application={null} email="ravi@example.com" />);
    await flush();

    const options = screen.getAllByRole("option").map((option) => option.textContent);
    expect(options.length).toBeGreaterThan(1);
    expect(options).toContain("Beauty");
    expect(options).toContain("Travel");
  });
});

describe("BrandApplicationClient approved holding", () => {
  const approvedProps = {
    view: "approved" as const,
    application: null,
    email: "ravi@example.com",
    initial: {
      brandRow: {
        state: "APPROVED_HOLDING" as BrandPathState,
        label: "Approved  -  Complete your brand profile",
        href: "/brand/application",
      },
      creatorCapability: false,
      brandProfileComplete: false,
    },
  };

  it("approved holding shows the SP4 promise and ships NO /brand studio link", () => {
    render(<BrandApplicationClient {...approvedProps} />);

    expect(screen.getByText(/arriving next/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Approved - Complete your brand profile" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /studio/i })).toBeNull();

    const offRouteLinks = screen
      .queryAllByRole("link")
      .map((link) => link.getAttribute("href") ?? "")
      .filter((href) => href.startsWith("/brand/") && href !== "/brand/application");
    expect(offRouteLinks).toEqual([]);
    expect(screen.queryByRole("button", { name: "Start application" })).toBeNull();
    expect(screen.queryByLabelText("Brand name")).toBeNull();
  });

  it("sends the category SLUG (not display name) when saving the brand profile", async () => {
    const profileFetch = vi.fn(
      async (url: unknown, init?: RequestInit): Promise<FetchReply> => {
        if (String(url) === "/api/brand/profile" && init?.method === "POST") {
          return { ok: true, status: 200, json: async () => ({ ok: true }) };
        }
        return { ok: true, status: 200, json: async () => ({ categories: [] }) };
      }
    );
    vi.stubGlobal("fetch", profileFetch as unknown as typeof fetch);

    render(
      <BrandApplicationClient
        {...approvedProps}
        categories={[
          { id: "c1", slug: "home", name: "Home & Decor" },
          { id: "c2", slug: "tech", name: "Tech & Gadgets" },
        ]}
      />
    );
    await flush();

    fireEvent.change(screen.getByLabelText(/brand name/i), { target: { value: "Zara Home" } });
    fireEvent.change(screen.getByLabelText(/category/i), { target: { value: "home" } });
    fireEvent.click(screen.getByRole("button", { name: "Save brand profile" }));

    await waitFor(() => {
      const post = profileFetch.mock.calls.find(
        ([u, init]) => String(u) === "/api/brand/profile" && init?.method === "POST"
      );
      expect(post).toBeDefined();
      const body = post?.[1]?.body as FormData | undefined;
      expect(body?.get("category")).toBe("home");
      expect(body?.get("brandName")).toBe("Zara Home");
    });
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
