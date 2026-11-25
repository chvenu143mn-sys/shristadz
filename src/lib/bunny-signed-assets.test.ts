import { describe, it, expect, vi, beforeEach } from "vitest";

const getStreamVideo = vi.hoisted(() => ({ fn: vi.fn() as any }));

vi.mock("@/lib/bunny", () => ({
  isStreamConfigured: () => true,
  getStreamVideo: (...args: unknown[]) => getStreamVideo.fn(...args),
}));

import { getBunnySignedAssetUrls, bunnyGuidFromUrl } from "./bunny-signed-assets";

const GUID = "277b1278-a9f1-4f5a-add4-81c2698361df";
const SIGNED_PLAYLIST =
  `https://cdn.b-cdn.net/bcdn_token=HS256-abc&token_ignore_params=true&token_path=%2F${GUID}%2F&expires=1795621082/${GUID}/playlist.m3u8`;
const RAW_URL = `https://cdn.b-cdn.net/${GUID}/playlist.m3u8`;

describe("bunnyGuidFromUrl", () => {
  it("extracts the guid from a playback url", () => {
    expect(bunnyGuidFromUrl(RAW_URL)).toBe(GUID);
  });

  it("returns null for urls without a guid", () => {
    expect(bunnyGuidFromUrl("https://example.com/video.m3u8")).toBeNull();
  });
});

describe("getBunnySignedAssetUrls", () => {
  beforeEach(() => getStreamVideo.fn.mockReset());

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
    const otherUrl = `https://cdn.b-cdn.net/${otherGuid}/playlist.m3u8`;
    getStreamVideo.fn.mockResolvedValue({ playlistUrl: otherUrl });
    const result = await getBunnySignedAssetUrls(otherUrl);
    expect(result).toBeNull();
  });
});
