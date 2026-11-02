import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { enqueueEvent, flushNow, getQueueSize } from "./batch-events";

const ev = (n: number) => ({
  type: "view" as const,
  targetId: `video-${n}`,
  at: 1_700_000_000_000 + n,
});

function ok() {
  return { ok: true } as Response;
}

function fail() {
  return { ok: false } as Response;
}

describe("batch-events retry bound", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(async () => fail()));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("retries a failed batch exactly once, then drops it", async () => {
    const fetchMock = vi.mocked(fetch);
    enqueueEvent(ev(1));

    await flushNow();
    // First flush: beacon-less POST fails, second attempt fails.
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(getQueueSize()).toBe(1);

    await flushNow();
    expect(fetchMock).toHaveBeenCalledTimes(4);
    // Second flush exhausted the attempt budget  -  no third round-trip.
    expect(getQueueSize()).toBe(0);

    await flushNow();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("backs off before the retry instead of re-POSTing every 5s", async () => {
    const fetchMock = vi.mocked(fetch);
    enqueueEvent(ev(2));

    await flushNow();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("does not re-POST a batch that landed on the second attempt", async () => {
    const fetchMock = vi.fn(async () => fail());
    fetchMock.mockImplementationOnce(async () => fail()).mockImplementationOnce(async () => ok());
    vi.stubGlobal("fetch", fetchMock);

    enqueueEvent(ev(3));
    await flushNow();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(getQueueSize()).toBe(0);
  });

  it("keeps fresh events queued behind a failed batch", async () => {
    const fetchMock = vi.mocked(fetch);
    enqueueEvent(ev(4));
    await flushNow();
    expect(getQueueSize()).toBe(1);

    enqueueEvent(ev(5));
    await flushNow();
    // The exhausted event is dropped; the one queued behind it gets its own
    // full budget rather than inheriting the dead one's attempts.
    expect(getQueueSize()).toBe(1);
    await flushNow();
    expect(getQueueSize()).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });
});
