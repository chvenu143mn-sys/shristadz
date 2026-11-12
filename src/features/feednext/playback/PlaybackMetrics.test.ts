import { describe, expect, it, vi } from "vitest";
import { createPlaybackMetrics, REBUFFER_EVENT_THRESHOLD_MS } from "./PlaybackMetrics";

describe("createPlaybackMetrics", () => {
  it("measures first frame from creation", () => {
    vi.useFakeTimers();
    const m = createPlaybackMetrics();
    vi.advanceTimersByTime(120);
    m.noteFirstFrame();
    expect(m.firstFrameMs()).toBe(120);
    vi.useRealTimers();
  });
  it("records first frame only once", () => {
    vi.useFakeTimers();
    const m = createPlaybackMetrics();
    vi.advanceTimersByTime(50);
    m.noteFirstFrame();
    vi.advanceTimersByTime(999);
    m.noteFirstFrame();
    expect(m.firstFrameMs()).toBe(50);
    vi.useRealTimers();
  });
  it("accumulates stall time", () => {
    vi.useFakeTimers();
    const m = createPlaybackMetrics();
    m.noteStallStart();
    vi.advanceTimersByTime(400);
    m.noteStallEnd();
    expect(m.totalStallMs()).toBe(400);
    vi.useRealTimers();
  });
  it("exports the event threshold", () => {
    expect(REBUFFER_EVENT_THRESHOLD_MS).toBe(300);
  });
});
