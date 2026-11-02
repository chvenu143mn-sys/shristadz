import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import DealsPage from "./page";

const listRow = {
  id: "d1",
  title: "Wireless earbuds deal",
  brand: "Acme",
  brandId: "b1",
  discount: 30,
  status: "PENDING_REVIEW",
  endsAt: null,
  createdAt: "2026-10-05T00:00:00.000Z",
  tapCount: 0,
};

describe("DealsPage bulk actions", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/deals/bulk")) {
        return { ok: true, json: async () => ({ ok: true, updated: 1 }) };
      }
      if (url.includes("/api/deals")) {
        return { ok: true, json: async () => ({ deals: [listRow], total: 1 }) };
      }
      return { ok: true, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends PATCH /api/deals/bulk when Approve is clicked with a selection", async () => {
    render(<DealsPage />);

    await screen.findByText("Wireless earbuds deal");

    fireEvent.click(screen.getByLabelText("Select all"));
    const selectedText = await screen.findByText(/1 deal\(s\) selected/);
    const bulkBar = selectedText.closest("div");
    expect(bulkBar).not.toBeNull();

    fireEvent.click(within(bulkBar as HTMLElement).getByRole("button", { name: "Approve" }));

    await waitFor(
      () => {
        expect(fetchMock).toHaveBeenCalledWith(
          "/api/deals/bulk",
          expect.objectContaining({ method: "PATCH" })
        );
      },
      { timeout: 2000 }
    );
    const bulkCall = fetchMock.mock.calls.find((c) => String(c[0]).includes("/api/deals/bulk"));
    const bulkInit = (bulkCall as unknown[])[1] as { body?: string } | undefined;
    expect(JSON.parse(String(bulkInit?.body ?? "{}")).status).toBe("ACTIVE");
  });

  it("does not send a bulk request while no rows are selected", async () => {
    render(<DealsPage />);
    await screen.findByText("Wireless earbuds deal");
    expect(screen.queryByText(/deal\(s\) selected/)).toBeNull();
  });
});
