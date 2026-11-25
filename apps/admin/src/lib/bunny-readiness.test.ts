import { describe, it, expect, vi, afterEach } from "vitest";

const PLAYBACK_URL =
  "https://vz-example.b-cdn.net/6345a3c3-a42b-4cb3-a200-a999ca87b864/playlist.m3u8";

function fakeFetch(status: number, body: unknown): typeof fetch {
  return vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })) as unknown as typeof fetch;
}

describe("bunnyPlaybackReady", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("accepts an encoded video with a playable duration", async () => {
    vi.stubEnv("BUNNY_STREAM_API_KEY", "test-key");
    vi.stubEnv("BUNNY_STREAM_LIBRARY_ID", "812262");
    const { bunnyPlaybackReady } = await import("./bunny-readiness");
    const result = await bunnyPlaybackReady(PLAYBACK_URL, fakeFetch(200, { status: 4, length: 14 }));
    expect(result).toEqual({ ready: true });
  });

  it("rejects a video still queued or encoding", async () => {
    vi.stubEnv("BUNNY_STREAM_API_KEY", "test-key");
    vi.stubEnv("BUNNY_STREAM_LIBRARY_ID", "812262");
    const { bunnyPlaybackReady } = await import("./bunny-readiness");
    const result = await bunnyPlaybackReady(PLAYBACK_URL, fakeFetch(200, { status: 0, length: 0 }));
    expect(result.ready).toBe(false);
    expect(result.reason).toMatch(/encoding/i);
  });

  it("rejects a finished encode with no playable duration", async () => {
    vi.stubEnv("BUNNY_STREAM_API_KEY", "test-key");
    vi.stubEnv("BUNNY_STREAM_LIBRARY_ID", "812262");
    const { bunnyPlaybackReady } = await import("./bunny-readiness");
    const result = await bunnyPlaybackReady(PLAYBACK_URL, fakeFetch(200, { status: 4, length: 0 }));
    expect(result.ready).toBe(false);
    expect(result.reason).toMatch(/duration/i);
  });

  it("fails closed when the Bunny credentials are missing", async () => {
    vi.stubEnv("BUNNY_STREAM_API_KEY", "");
    vi.stubEnv("BUNNY_STREAM_LIBRARY_ID", "");
    const fetchMock = fakeFetch(200, { status: 4, length: 14 });
    const { bunnyPlaybackReady } = await import("./bunny-readiness");
    const result = await bunnyPlaybackReady(PLAYBACK_URL, fetchMock);
    expect(result.ready).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails closed when the URL carries no Bunny guid", async () => {
    vi.stubEnv("BUNNY_STREAM_API_KEY", "test-key");
    vi.stubEnv("BUNNY_STREAM_LIBRARY_ID", "812262");
    const { bunnyPlaybackReady } = await import("./bunny-readiness");
    const result = await bunnyPlaybackReady("https://example.com/video.m3u8", fakeFetch(200, {}));
    expect(result.ready).toBe(false);
  });
});
