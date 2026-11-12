import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VideoSurface } from "./VideoSurface";
import { trackEvent } from "@/services/analytics";
import { getPlayback } from "../preload/playback-state";

vi.mock("@/services/analytics", () => ({
  trackFirstWatch: vi.fn(),
  trackEvent: vi.fn(),
}));

const h = vi.hoisted(() => ({ instances: [] as any[] }));

class FakeHls {
  static isSupported() {
    return true;
  }
  static Events = { ERROR: "hlsError" } as const;
  static ErrorTypes = { NETWORK_ERROR: "networkError", MEDIA_ERROR: "mediaError" } as const;
  handlers: Record<string, (e?: unknown, d?: unknown) => void> = {};
  source?: string;
  constructor() {
    h.instances.push(this);
  }
  loadSource(url: string) {
    this.source = url;
  }
  attachMedia() {}
  startLoad() {}
  recoverMediaError() {}
  destroy() {}
  on(type: string, cb: (e?: unknown, d?: unknown) => void) {
    this.handlers[type] = cb;
  }
}

vi.mock("hls.js", () => ({ default: FakeHls }));

const originalCreateElement = document.createElement.bind(document);

function makeVideo() {
  const v = originalCreateElement("video") as HTMLVideoElement;
  v.play = vi.fn(() => Promise.resolve());
  v.pause = vi.fn();
  v.load = vi.fn();
  Object.defineProperty(v, "readyState", { value: 2, configurable: true });
  return v;
}

beforeEach(() => {
  h.instances.length = 0;
  vi.mocked(trackEvent).mockClear();
  vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
    if (tag === "video") return makeVideo() as unknown as HTMLElement;
    return originalCreateElement(tag);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function baseProps(overrides: Partial<Parameters<typeof VideoSurface>[0]> = {}) {
  return {
    videoId: "v1",
    src: "https://cdn.test/v1/playlist.m3u8?token=t",
    poster: null,
    active: false,
    shouldMount: true,
    preheat: false,
    soundOn: false,
    onAutoplayBlocked: () => {},
    ...overrides,
  };
}

async function flushMicrotasks() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

describe("VideoSurface telemetry", () => {
  it("emits exactly one video_error with code/details for one fatal HLS failure", async () => {
    await act(async () => {
      render(<VideoSurface {...baseProps({ active: true })} />);
    });
    await flushMicrotasks();
    const inst = h.instances[0];
    expect(inst).toBeTruthy();
    // MEDIA_ERROR retries twice (counters increment before comparing), so the
    // third dispatch reaches fail().
    const fatal = {
      fatal: true,
      type: "mediaError",
      response: { code: 403 },
      details: "banned",
    };
    await act(async () => {
      inst.handlers["hlsError"](undefined, fatal);
      inst.handlers["hlsError"](undefined, fatal);
      inst.handlers["hlsError"](undefined, fatal);
    });
    // The media element also fires an error event for the same failure; the
    // reportedErrorRef guard must suppress the duplicate.
    const video = document.querySelector("video");
    await act(async () => {
      video?.dispatchEvent(new Event("error"));
    });
    const errors = vi.mocked(trackEvent).mock.calls.filter((c) => c[0].name === "video_error");
    expect(errors).toHaveLength(1);
    expect(errors[0][0]).toEqual({
      name: "video_error",
      properties: { videoId: "v1", type: "mediaError", code: 403, details: "banned" },
    });
  });

  it("does not emit video_rebuffer from preheat-phase stalls", async () => {
    const { rerender } = render(<VideoSurface {...baseProps({ preheat: true })} />);
    await flushMicrotasks();
    const video = document.querySelector("video")!;
    await act(async () => {
      video.dispatchEvent(new Event("waiting"));
      video.dispatchEvent(new Event("stalled"));
    });
    await act(async () => {
      rerender(<VideoSurface {...baseProps({ preheat: false, active: true })} />);
    });
    await act(async () => {
      video.dispatchEvent(new Event("playing"));
    });
    expect(vi.mocked(trackEvent).mock.calls.some((c) => c[0].name === "video_rebuffer")).toBe(false);
  });

  it("reports playback state to the shared store", async () => {
    await act(async () => {
      render(<VideoSurface {...baseProps({ active: true })} />);
    });
    await flushMicrotasks();
    const video = document.querySelector("video")!;
    await act(async () => {
      video.dispatchEvent(new Event("playing"));
    });
    expect(getPlayback()).toBe(true);
    await act(async () => {
      video.dispatchEvent(new Event("waiting"));
    });
    expect(getPlayback()).toBe(false);
  });
});
