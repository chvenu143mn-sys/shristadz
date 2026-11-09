import { afterEach, describe, expect, it } from "vitest";
import { getPlayback, reportPlayback, subscribePlayback } from "./playback-state";

afterEach(() => {
  reportPlayback(false);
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
});
