import { render, screen, fireEvent, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ActivityClient, type NotificationItem } from "./ActivityClient";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));
const pushMock = vi.fn();

vi.mock("@/hooks/useBack", () => ({
  useBack: () => vi.fn(),
}));

vi.mock("@/hooks/useFollow", () => ({
  useFollow: () => ({ following: false, toggle: vi.fn(), isOwn: false, busy: false }),
}));

vi.mock("@/lib/ui/Toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@/lib/realtime", () => ({
  useLiveTable: vi.fn(),
  useOnLive: vi.fn(),
  useThrottledLive: (fn: () => void) => fn,
}));

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => ({ ok: true, json: async () => ({}) }));
  pushMock.mockClear();
  vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function item(overrides: Partial<NotificationItem> = {}): NotificationItem {
  return {
    id: "n1",
    kind: "like",
    title: "Priya liked your video",
    createdAt: new Date().toISOString(),
    isRead: false,
    href: "/video/v1",
    actor: { id: "u1", username: "priya", name: "Priya", image: null },
    video: { id: "v1", thumbnailUrl: null },
    ...overrides,
  };
}

describe("ActivityClient read state", () => {
  it("keeps unread notifications visible instead of auto-marking them read", async () => {
    vi.useFakeTimers();
    render(<ActivityClient initial={[item()]} userId="me" />);
    expect(screen.getByText(/liked your video/)).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    const patches = fetchMock.mock.calls
      .map(([, init]) => init)
      .filter((init): init is RequestInit => init?.method === "PATCH");
    expect(patches).toHaveLength(0);
    expect(screen.getByText(/liked your video/)).toBeInTheDocument();
    expect(screen.getByText("New")).toBeInTheDocument();
  });

  it("marks only the opened notification read and navigates to it", async () => {
    render(<ActivityClient initial={[item(), item({ id: "n2", title: "Ravi started following you", kind: "follow", href: undefined })]} userId="me" />);
    fireEvent.click(screen.getByRole("button", { name: "Priya liked your video" }));
    const patches = fetchMock.mock.calls
      .map(([, init]) => init)
      .filter((init): init is RequestInit => init?.method === "PATCH");
    expect(patches).toHaveLength(1);
    expect(JSON.parse(String(patches[0]?.body))).toEqual({ notificationIds: ["n1"] });
    expect(pushMock).toHaveBeenCalledWith("/activity/n1");
  });

  it("marks all unread rows read, confirms with the server and refreshes the badge", async () => {
    fetchMock.mockImplementation(async (_url: unknown, init?: RequestInit) => {
      if (init?.method === "PATCH") {
        return { ok: true, json: async () => ({ success: true, markAllRead: true, updated: 2 }) };
      }
      return { ok: true, json: async () => ({ notifications: [] }) };
    });
    render(<ActivityClient initial={[item(), item({ id: "n2", title: "Ravi started following you", kind: "follow" })]} userId="me" />);
    fireEvent.click(screen.getByRole("button", { name: "Mark all read" }));
    await act(async () => {
      await Promise.resolve();
    });
    const patch = fetchMock.mock.calls
      .map(([, init]) => init)
      .find((init) => init?.method === "PATCH");
    expect(JSON.parse(String(patch?.body))).toEqual({ markAllRead: true });
    expect(screen.queryByText("New")).not.toBeInTheDocument();
  });
});
