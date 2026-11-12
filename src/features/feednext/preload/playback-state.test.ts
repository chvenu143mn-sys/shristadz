import { afterEach, describe, expect, it } from "vitest";
import {
  getForwardBuffer,
  getPlayback,
  reportForwardBuffer,
  reportPlayback,
  subscribeForwardBuffer,
  subscribePlayback,
} from "./playback-state";

afterEach(() => {
  reportPlayback(false);
  reportForwardBuffer(false);
});

describe("playback-state", () => {
  it("defaults to not playing", () => {
    expect(getPlayback()).toBe(false);
  });
  it("reports and reads the current state", () => {
    reportPlayback(true);
    expect(getPlayback()).toBe(true);
    reportPlayback(false);
    expect(getPlayback()).toBe(false);
  });
  it("notifies subscribers on change only", () => {
    const seen: boolean[] = [];
    const unsubscribe = subscribePlayback((v) => seen.push(v));
    reportPlayback(true);
    reportPlayback(true);
    expect(seen).toEqual([true]);
    unsubscribe();
    reportPlayback(false);
    expect(seen).toEqual([true]);
  });
  it("tracks forward-buffer readiness separately", () => {
    expect(getForwardBuffer()).toBe(false);
    reportForwardBuffer(true);
    expect(getForwardBuffer()).toBe(true);
    const seen: boolean[] = [];
    const unsubscribe = subscribeForwardBuffer((v) => seen.push(v));
    reportForwardBuffer(false);
    expect(seen).toEqual([false]);
    unsubscribe();
  });
});
