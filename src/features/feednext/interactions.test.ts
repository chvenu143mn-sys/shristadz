import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { sendFeedEvents } from "./interactions";

describe("sendFeedEvents flush safety", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("a debounce flush firing after the environment tore down does not throw", () => {
    sendFeedEvents([{ type: "like", targetId: "v1" }]);
    vi.stubGlobal("fetch", undefined);
    expect(() => vi.runAllTimers()).not.toThrow();
  });

  it("flushes queued events to /api/events/batch while fetch exists", () => {
    sendFeedEvents([{ type: "save", targetId: "v2" }]);
    vi.runAllTimers();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/api/events/batch",
      expect.objectContaining({ method: "POST" })
    );
  });
});
