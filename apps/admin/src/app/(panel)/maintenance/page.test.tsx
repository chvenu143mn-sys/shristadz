import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";

import MaintenancePage from "./page";

describe("MaintenancePage toggle", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let releasePost: (() => void) | null;

  beforeEach(() => {
    releasePost = null;
    fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        return await new Promise((resolve) => {
          releasePost = () => resolve({ ok: true, json: async () => ({ ok: true }) });
        });
      }
      return { ok: true, json: async () => ({ enabled: false, message: "", windows: [] }) };
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("ignores a second click while the first toggle is still saving", async () => {
    render(<MaintenancePage />);
    const toggle = await screen.findByRole("switch", { name: "Toggle maintenance mode" });

    fireEvent.click(toggle);
    fireEvent.click(toggle);

    const posts = fetchMock.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === "POST");
    expect(posts).toHaveLength(1);
    expect(JSON.parse(String((posts[0][1] as RequestInit).body))).toEqual({ enabled: true });
    await act(async () => {
      releasePost?.();
    });
  });
});
