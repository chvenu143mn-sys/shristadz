import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getCircuitBreaker, resetAllCircuitBreakers } from "./circuit-breaker";
import { getStreamVideo } from "./bunny";

const GUID = "277b1278-a9f1-4f5a-add4-81c2698361df";

describe("getStreamVideo", () => {
  beforeEach(() => {
    vi.stubEnv("BUNNY_STREAM_LIBRARY_ID", "812262");
    vi.stubEnv("BUNNY_STREAM_API_KEY", "test-key");
    vi.stubEnv("BUNNY_STREAM_CDN_HOSTNAME", "cdn.b-cdn.net");
    resetAllCircuitBreakers();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("answers null for a video Bunny no longer has", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
    await expect(getStreamVideo(GUID)).resolves.toBeNull();
  });

  it("does not count a missing video as a stream failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
    await getStreamVideo(GUID);
    await getStreamVideo(GUID);
    await getStreamVideo(GUID);
    const breaker = getCircuitBreaker("bunny_stream");
    expect(breaker.metrics.failures).toBe(0);
    expect(breaker.metrics.state).toBe("CLOSED");
  });

  it("does not retry a missing video", async () => {
    const fetchMock = vi.fn(async () => new Response("", { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    await getStreamVideo(GUID);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("still throws, and counts the failure, on an upstream error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    await expect(getStreamVideo(GUID)).rejects.toThrow("Bunny get video failed: 500");
    expect(getCircuitBreaker("bunny_stream").metrics.failures).toBe(1);
  });
});
