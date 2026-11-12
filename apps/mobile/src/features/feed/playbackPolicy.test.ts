import { describe, expect, it } from "vitest";

import { FORWARD_BUFFER_TARGET_SECONDS, shouldPreloadNext } from "./playbackPolicy";

const favorable = {
  hasNext: true,
  isPlaying: true,
  sufficientlyBuffered: true,
  dataSaver: false,
  network: { effectiveType: "4g", downlink: 8 },
};

describe("shouldPreloadNext", () => {
  it("preloads when every signal is favorable", () => {
    expect(shouldPreloadNext(favorable)).toBe(true);
  });

  it("denies when there is no next video", () => {
    expect(shouldPreloadNext({ ...favorable, hasNext: false })).toBe(false);
  });

  it("denies when nothing is playing", () => {
    expect(shouldPreloadNext({ ...favorable, isPlaying: false })).toBe(false);
  });

  it("denies when the forward buffer is not sufficiently filled", () => {
    expect(shouldPreloadNext({ ...favorable, sufficientlyBuffered: false })).toBe(false);
  });

  it("denies when the OS data saver is on", () => {
    expect(shouldPreloadNext({ ...favorable, dataSaver: true })).toBe(false);
  });

  it("denies when the network info reports data saver", () => {
    expect(shouldPreloadNext({ ...favorable, network: { effectiveType: "4g", downlink: 8, dataSaver: true } })).toBe(false);
  });

  it("denies on effectiveType slow-2g", () => {
    expect(shouldPreloadNext({ ...favorable, network: { effectiveType: "slow-2g", downlink: 0.1 } })).toBe(false);
  });

  it("denies on effectiveType 2g", () => {
    expect(shouldPreloadNext({ ...favorable, network: { effectiveType: "2g", downlink: 0.2 } })).toBe(false);
  });

  it("denies on a downlink below 0.3 Mbps even on a decent connection type", () => {
    expect(shouldPreloadNext({ ...favorable, network: { effectiveType: "4g", downlink: 0.2 } })).toBe(false);
  });

  it("allows a downlink of exactly 0.3 Mbps (boundary, < 0.3 denies)", () => {
    expect(shouldPreloadNext({ ...favorable, network: { effectiveType: "3g", downlink: 0.3 } })).toBe(true);
  });

  it("denies when network info is entirely absent", () => {
    expect(shouldPreloadNext({ ...favorable, network: undefined })).toBe(false);
    expect(shouldPreloadNext({ ...favorable, network: null })).toBe(false);
  });

  it("denies when the network object has no usable signal (all-undefined)", () => {
    expect(shouldPreloadNext({ ...favorable, network: {} })).toBe(false);
  });

  it("allows when only effectiveType is known and it is fast", () => {
    expect(shouldPreloadNext({ ...favorable, network: { effectiveType: "4g" } })).toBe(true);
  });

  it("allows when only downlink is known and it is fast", () => {
    expect(shouldPreloadNext({ ...favorable, network: { downlink: 1.5 } })).toBe(true);
  });

  it("matches effectiveType case-insensitively", () => {
    expect(shouldPreloadNext({ ...favorable, network: { effectiveType: "SLOW-2G", downlink: 0.1 } })).toBe(false);
    expect(shouldPreloadNext({ ...favorable, network: { effectiveType: "4G" } })).toBe(true);
  });

  it("allows on 3g/5g; unknown non-empty effectiveType still counts as a signal", () => {
    expect(shouldPreloadNext({ ...favorable, network: { effectiveType: "3g", downlink: 1 } })).toBe(true);
    expect(shouldPreloadNext({ ...favorable, network: { effectiveType: "5g", downlink: 10 } })).toBe(true);
    expect(shouldPreloadNext({ ...favorable, network: { effectiveType: "something-weird" } })).toBe(true);
  });

  it("ignores a NaN downlink for the fast-path but still requires some signal", () => {
    expect(shouldPreloadNext({ ...favorable, network: { effectiveType: "4g", downlink: Number.NaN } })).toBe(true);
    expect(shouldPreloadNext({ ...favorable, network: { downlink: Number.NaN } })).toBe(false);
  });

  it("exports the agreed forward buffer target", () => {
    expect(FORWARD_BUFFER_TARGET_SECONDS).toBe(8);
  });
});
