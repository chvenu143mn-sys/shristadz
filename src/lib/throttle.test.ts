import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createThrottled } from "./throttle";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createThrottled", () => {
  it("fires immediately on first call, then at most once per window", () => {
    const spy = vi.fn();
    const t = createThrottled(spy, 1000);
    t();
    expect(spy).toHaveBeenCalledTimes(1);
    t();
    t();
    vi.advanceTimersByTime(999);
    expect(spy).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("coalesces trailing calls to one execution", () => {
    const spy = vi.fn();
    const t = createThrottled(spy, 500);
    t("a");
    t("b");
    t("c");
    vi.advanceTimersByTime(500);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy.mock.calls[1]).toEqual(["c"]);
  });

  it("cancel() drops pending trailing execution", () => {
    const spy = vi.fn();
    const t = createThrottled(spy, 500);
    t();
    t();
    t.cancel();
    vi.advanceTimersByTime(500);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
