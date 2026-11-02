import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QuietHoursSection } from "./QuietHours";

function mockFetchOnce(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    json: async () => body,
  });
}

describe("QuietHoursSection", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", mockFetchOnce(200, {
      enabled: true,
      timezone: "UTC",
      startMinute: 1320,
      endMinute: 480,
      days: [0, 1, 2, 3, 4, 5, 6],
      exemptTypes: [],
    }));
  });

  it("renders the save button after loading", async () => {
    render(<QuietHoursSection />);
    await waitFor(() => expect(screen.getByText("Save quiet hours")).toBeTruthy());
    expect(screen.getByText("Do not disturb")).toBeTruthy();
  });

  it("toggle on/off updates aria-pressed", async () => {
    render(<QuietHoursSection />);
    await waitFor(() => expect(screen.getByText("Save quiet hours")).toBeTruthy());

    const toggle = screen.getByRole("button", { name: "On" });
    expect(toggle.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Off" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("day buttons toggle", async () => {
    render(<QuietHoursSection />);
    await waitFor(() => expect(screen.getByText("Save quiet hours")).toBeTruthy());

    const mon = screen.getByRole("button", { name: "Mon" });
    expect(mon.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(mon);
    expect(mon.getAttribute("aria-pressed")).toBe("false");
  });

  it("save issues a PUT with the state", async () => {
    const put = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", put);

    render(<QuietHoursSection />);
    await waitFor(() => expect(screen.getByText("Save quiet hours")).toBeTruthy());

    fireEvent.click(screen.getByText("Save quiet hours"));
    await waitFor(() => {
      const putCall = put.mock.calls.find(([, init]) => init?.method === "PUT");
      expect(putCall).toBeTruthy();
    });
    const [url, init] = putCall!;
    expect(url).toBe("/api/push/quiet-hours");
    const body = JSON.parse(init.body);
    expect(body.enabled).toBe(true);
    expect(Array.isArray(body.days)).toBe(true);
  });
});
