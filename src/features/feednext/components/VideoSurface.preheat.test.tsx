import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VideoSurface } from "./VideoSurface";

class FakeHls {
  static isSupported() {
    return true;
  }
  static Events = { ERROR: "hlsError" } as const;
  static ErrorTypes = { NETWORK_ERROR: "networkError", MEDIA_ERROR: "mediaError" } as const;
  loadSource(url: string) {
    this.source = url;
  }
  attachMedia(v: HTMLVideoElement) {
    lastAttached.push(v);
  }
  startLoad() {}
  recoverMediaError() {}
  destroy() {
    this.destroyed = true;
  }
  on() {}
  source?: string;
  destroyed?: boolean;
}

vi.mock("hls.js", () => ({ default: FakeHls }));

let lastAttached: HTMLVideoElement[] = [];
let destroySpy: ReturnType<typeof vi.spyOn>;

function makeVideo() {
  const v = originalCreateElement("video") as HTMLVideoElement;
  v.play = vi.fn(() => Promise.resolve());
  v.pause = vi.fn();
  v.load = vi.fn();
  Object.defineProperty(v, "readyState", { value: 2, configurable: true });
  return v;
}

const originalCreateElement = document.createElement.bind(document);

beforeEach(() => {
  lastAttached = [];
  destroySpy = vi.spyOn(FakeHls.prototype, "destroy");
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

describe("VideoSurface preheat", () => {
  it("preheat attaches the source without calling play()", async () => {
    await act(async () => {
      render(<VideoSurface {...baseProps({ preheat: true })} />);
    });
    await flushMicrotasks();
    expect(lastAttached.length).toBe(1);
    expect(lastAttached[0].play).not.toHaveBeenCalled();
  });

  it("preheat works for a plain MP4 source", async () => {
    await act(async () => {
      render(<VideoSurface {...baseProps({ preheat: true, src: "https://cdn.test/v1.mp4" })} />);
    });
    await flushMicrotasks();
    const video = document.querySelector("video");
    expect(video?.getAttribute("src")).toContain("v1.mp4");
    expect((video as HTMLVideoElement).play).not.toHaveBeenCalled();
  });

  it("flips from preheat to active without re-attaching", async () => {
    const { rerender } = render(<VideoSurface {...baseProps({ preheat: true })} />);
    await flushMicrotasks();
    const attachCount = lastAttached.length;
    await act(async () => {
      rerender(<VideoSurface {...baseProps({ preheat: false, active: true })} />);
    });
    expect(lastAttached.length).toBe(attachCount);
    expect(lastAttached[0].play).toHaveBeenCalled();
  });

  it("still attaches when the flip to active races the HLS import", async () => {
    const { rerender } = render(<VideoSurface {...baseProps({ preheat: true })} />);
    // Flip before the dynamic import resolves (no microtask flush yet).
    await act(async () => {
      rerender(<VideoSurface {...baseProps({ preheat: false, active: true })} />);
    });
    // Now let the import resolve.
    await flushMicrotasks();
    expect(lastAttached.length).toBe(1);
    expect(lastAttached[0].play).toHaveBeenCalled();
  });

  it("releases the HLS instance when the slide leaves the window", async () => {
    const { rerender } = render(<VideoSurface {...baseProps({ preheat: true })} />);
    await flushMicrotasks();
    expect(destroySpy).not.toHaveBeenCalled();
    await act(async () => {
      rerender(<VideoSurface {...baseProps({ preheat: false, shouldMount: false })} />);
    });
    expect(destroySpy).toHaveBeenCalledTimes(1);
  });
});
