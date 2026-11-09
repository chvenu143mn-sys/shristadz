import { describe, expect, it } from "vitest";
import { shouldPreloadNext, type PreloadContext } from "./PreloadPolicy";

function ctx(overrides: Partial<PreloadContext> = {}): PreloadContext {
  return {
    hasNext: true,
    isPlaying: true,
    sufficientlyBuffered: true,
    dataSaver: false,
    network: { effectiveType: "4g", downlinkMbps: 4, saveData: false },
    ...overrides,
  };
}

describe("shouldPreloadNext", () => {
  it("preloads on a healthy 4g connection", () => {
    expect(shouldPreloadNext(ctx())).toBe(true);
  });
  it("never preloads when there is no next video", () => {
    expect(shouldPreloadNext(ctx({ hasNext: false }))).toBe(false);
  });
  it("never preloads when the user has enabled native data saver", () => {
    expect(shouldPreloadNext(ctx({ dataSaver: true }))).toBe(false);
  });
  it("never preloads when the browser reports saveData", () => {
    expect(shouldPreloadNext(ctx({ network: { effectiveType: "4g", saveData: true } }))).toBe(false);
  });
  it("never preloads on slow-2g or 2g", () => {
    expect(shouldPreloadNext(ctx({ network: { effectiveType: "slow-2g" } }))).toBe(false);
    expect(shouldPreloadNext(ctx({ network: { effectiveType: "2g" } }))).toBe(false);
  });
  it("never preloads when the current video is not playing", () => {
    expect(shouldPreloadNext(ctx({ isPlaying: false }))).toBe(false);
  });
  it("never preloads until the current video is sufficiently buffered", () => {
    expect(shouldPreloadNext(ctx({ sufficientlyBuffered: false }))).toBe(false);
  });
  it("never preloads on very low downlink", () => {
    expect(shouldPreloadNext(ctx({ network: { effectiveType: "3g", downlinkMbps: 0.2 } }))).toBe(false);
  });
  it("preloads on 3g with adequate downlink", () => {
    expect(shouldPreloadNext(ctx({ network: { effectiveType: "3g", downlinkMbps: 1.5 } }))).toBe(true);
  });
  it("never preloads when no network information is available", () => {
    expect(shouldPreloadNext(ctx({ network: {} }))).toBe(false);
    expect(shouldPreloadNext(ctx({ network: { effectiveType: undefined, downlinkMbps: undefined } }))).toBe(false);
  });
  it("never preloads on a zero downlink", () => {
    expect(shouldPreloadNext(ctx({ network: { effectiveType: "3g", downlinkMbps: 0 } }))).toBe(false);
  });
  it("never preloads on a non-finite downlink", () => {
    expect(shouldPreloadNext(ctx({ network: { downlinkMbps: Number.NaN } }))).toBe(false);
  });
});
