import { render, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { AppBoot } from "./AppBoot";

vi.mock("next/navigation", () => ({
  usePathname: () => "/feed",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

function okResponse() {
  return {
    ok: true,
    json: async () => ({ status: "AUTHENTICATED", destination: null, error: null }),
  };
}

describe("AppBoot cold-start flow fetch", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    document.body.innerHTML = "";
    fetchMock = vi.fn().mockResolvedValue(okResponse());
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("skips /api/flow/state when the document carries the flow-guarded marker", async () => {
    document.body.innerHTML = '<div data-flow-guarded="1"></div>';
    render(<AppBoot />);
    await waitFor(() => expect(fetchMock).not.toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it("fetches /api/flow/state exactly once when the marker is absent", async () => {
    render(<AppBoot />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/api/flow/state?path=");
  });
});
