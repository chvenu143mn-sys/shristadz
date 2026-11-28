import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VideoSurface } from "./VideoSurface";

class FakeHls {
  static isSupported() { return true; }
  static Events = { ERROR: "hlsError" } as const;
  static ErrorTypes = { NETWORK_ERROR: "networkError", MEDIA_ERROR: "mediaError" } as const;
  loadSource() {}
  attachMedia() {}
  startLoad() {}
  recoverMediaError() {}
  destroy() {}
  on() {}
}
vi.mock("hls.js", () => ({ default: FakeHls }));

const originalCreateElement = document.createElement.bind(document);

beforeEach(() => {
  vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
    if (tag !== "video") return originalCreateElement(tag);
    const v = originalCreateElement("video") as HTMLVideoElement;
    v.play = vi.fn(() => Promise.resolve());
    v.pause = vi.fn();
    v.load = vi.fn();
    Object.defineProperty(v, "readyState", { value: 2, configurable: true });
    return v;
  });
});
afterEach(() => vi.restoreAllMocks());

describe("MP4 fast-start with HLS fallback", () => {
  it("attaches the MP4 rendition first and steps down on media error", () => {
    render(
      <VideoSurface
        videoId="v1"
        src="https://cdn.test/v1/playlist.m3u8?token=t"
        fastStartUrl="https://cdn.test/v1/play_480p.mp4"
        fastStartFallbackUrl="https://cdn.test/v1/play_240p.mp4"
        poster={null}
        active
        shouldMount
        soundOn={false}
        onAutoplayBlocked={() => {}}
      />
    );
    const video = document.querySelector("video")!;
    expect(video.src).toContain("play_480p.mp4");
    act(() => video.dispatchEvent(new Event("error")));
    expect(video.src).toContain("play_240p.mp4");
  });
});
