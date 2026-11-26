import { describe, it, expect, vi, beforeEach } from "vitest";

const getStreamVideo = vi.hoisted(() => ({ fn: vi.fn() as any }));

vi.mock("@/lib/bunny", () => ({
  isStreamConfigured: () => true,
  getStreamVideo: (...args: unknown[]) => getStreamVideo.fn(...args),
}));

import {
  getBunnySignedAssetUrls,
  bunnyGuidFromUrl,
  __resetSignedAssetCacheForTests,
} from "./bunny-signed-assets";

const GUID = "277b1278-a9f1-4f5a-add4-81c2698361df";
const SIGNED_PLAYLIST =
  `https://cdn.b-cdn.net/bcdn_token=HS256-abc&token_ignore_params=true&token_path=%2F${GUID}%2F&expires=1795621082/${GUID}/playlist.m3u8`;
const RAW_URL = `https://cdn.b-cdn.net/${GUID}/playlist.m3u8`;

function urlFor(guid: string) {
  return `https://cdn.b-cdn.net/${guid}/playlist.m3u8`;
}

function guidFor(n: number) {
  return `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
}

describe("bunnyGuidFromUrl", () => {
  it("extracts the guid from a playback url", () => {
    expect(bunnyGuidFromUrl(RAW_URL)).toBe(GUID);
  });

  it("returns null for urls without a guid", () => {
    expect(bunnyGuidFromUrl("https://example.com/video.m3u8")).toBeNull();
  });
});

describe("getBunnySignedAssetUrls", () => {
  beforeEach(() => {
    getStreamVideo.fn.mockReset();
    __resetSignedAssetCacheForTests();
    vi.useRealTimers();
  });

  it("derives signed playlist and thumbnail from Bunny's directory token", async () => {
    getStreamVideo.fn.mockResolvedValue({ playlistUrl: SIGNED_PLAYLIST });
    const result = await getBunnySignedAssetUrls(RAW_URL);
    expect(result?.videoUrl).toBe(SIGNED_PLAYLIST);
    expect(result?.thumbnailUrl).toBe(
      `https://cdn.b-cdn.net/bcdn_token=HS256-abc&token_ignore_params=true&token_path=%2F${GUID}%2F&expires=1795621082/${GUID}/thumbnail.jpg`
    );
  });

  it("returns null when Bunny did not issue a directory token", async () => {
    const otherGuid = "11111111-2222-4333-8444-555555555555";
    getStreamVideo.fn.mockResolvedValue({ playlistUrl: urlFor(otherGuid) });
    const result = await getBunnySignedAssetUrls(urlFor(otherGuid));
    expect(result).toBeNull();
  });

  it("reuses a signed playlist instead of calling Bunny on every load", async () => {
    getStreamVideo.fn.mockResolvedValue({ playlistUrl: SIGNED_PLAYLIST });
    await getBunnySignedAssetUrls(RAW_URL);
    await getBunnySignedAssetUrls(RAW_URL);
    expect(getStreamVideo.fn).toHaveBeenCalledTimes(1);
  });

  it("remembers a guid Bunny no longer has", async () => {
    getStreamVideo.fn.mockResolvedValue(null);
    expect(await getBunnySignedAssetUrls(RAW_URL)).toBeNull();
    expect(await getBunnySignedAssetUrls(RAW_URL)).toBeNull();
    expect(getStreamVideo.fn).toHaveBeenCalledTimes(1);
  });

  it("remembers a failed lookup so one burst does not repeat it", async () => {
    getStreamVideo.fn.mockRejectedValue(new Error("Bunny get video failed: 503"));
    expect(await getBunnySignedAssetUrls(RAW_URL)).toBeNull();
    expect(await getBunnySignedAssetUrls(RAW_URL)).toBeNull();
    expect(getStreamVideo.fn).toHaveBeenCalledTimes(1);
  });

  it("re-probes an absent guid once the five-minute window lapses", async () => {
    vi.useFakeTimers();
    getStreamVideo.fn.mockResolvedValue(null);
    expect(await getBunnySignedAssetUrls(RAW_URL)).toBeNull();

    vi.advanceTimersByTime(5 * 60 * 1000 + 1);
    getStreamVideo.fn.mockResolvedValue({ playlistUrl: SIGNED_PLAYLIST });
    const result = await getBunnySignedAssetUrls(RAW_URL);
    expect(result?.videoUrl).toBe(SIGNED_PLAYLIST);
    expect(getStreamVideo.fn).toHaveBeenCalledTimes(2);
  });

  it("re-probes a failed lookup after its shorter window", async () => {
    vi.useFakeTimers();
    getStreamVideo.fn.mockRejectedValueOnce(new Error("Bunny get video failed: 503"));
    getStreamVideo.fn.mockResolvedValue({ playlistUrl: SIGNED_PLAYLIST });
    expect(await getBunnySignedAssetUrls(RAW_URL)).toBeNull();

    vi.advanceTimersByTime(31 * 1000);
    const result = await getBunnySignedAssetUrls(RAW_URL);
    expect(result?.videoUrl).toBe(SIGNED_PLAYLIST);
    expect(getStreamVideo.fn).toHaveBeenCalledTimes(2);
  });

  it("evicts the oldest entries instead of growing without bound", async () => {
    getStreamVideo.fn.mockResolvedValue(null);
    for (let i = 1; i <= 1001; i += 1) {
      await getBunnySignedAssetUrls(urlFor(guidFor(i)));
    }
    expect(getStreamVideo.fn).toHaveBeenCalledTimes(1001);

    await getBunnySignedAssetUrls(urlFor(guidFor(1)));
    expect(getStreamVideo.fn).toHaveBeenCalledTimes(1002);
  });
});
