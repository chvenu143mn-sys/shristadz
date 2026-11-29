import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";

import MaintenancePage from "./page";

function makeFetchMock(initialEnabled: boolean) {
  let releasePost: (() => void) | null = null;
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === "POST") {
      return await new Promise((resolve) => {
        releasePost = () => resolve({ ok: true, json: async () => ({ ok: true }) });
      });
    }
    return { ok: true, json: async () => ({ enabled: initialEnabled, message: "", windows: [] }) };
  });
  return {
    fetchMock,
    release: () => releasePost?.(),
    posts: () =>
      fetchMock.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === "POST"),
  };
}

describe("MaintenancePage toggle", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks for confirmation before turning maintenance mode on", async () => {
    const { fetchMock, posts } = makeFetchMock(false);
    vi.stubGlobal("fetch", fetchMock);
    render(<MaintenancePage />);
    const toggle = await screen.findByRole("switch", { name: "Toggle maintenance mode" });

    fireEvent.click(toggle);

    expect(await screen.findByText("Turn on maintenance mode?")).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });

  it("posts once when the turn-on confirmation is accepted", async () => {
    const { fetchMock, posts, release } = makeFetchMock(false);
    vi.stubGlobal("fetch", fetchMock);
    render(<MaintenancePage />);
    const toggle = await screen.findByRole("switch", { name: "Toggle maintenance mode" });

    fireEvent.click(toggle);
    fireEvent.click(await screen.findByRole("button", { name: "Turn on" }));

    expect(posts()).toHaveLength(1);
    expect(JSON.parse(String((posts()[0][1] as RequestInit).body))).toEqual({ enabled: true });
    await act(async () => {
      release();
    });
  });

  it("turns maintenance mode off without a confirmation", async () => {
    const { fetchMock, posts, release } = makeFetchMock(true);
    vi.stubGlobal("fetch", fetchMock);
    render(<MaintenancePage />);
    const toggle = await screen.findByRole("switch", { name: "Toggle maintenance mode" });

    fireEvent.click(toggle);

    expect(screen.queryByText("Turn on maintenance mode?")).not.toBeInTheDocument();
    expect(posts()).toHaveLength(1);
    expect(JSON.parse(String((posts()[0][1] as RequestInit).body))).toEqual({ enabled: false });
    await act(async () => {
      release();
    });
  });
});
