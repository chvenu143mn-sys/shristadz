import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";

vi.mock("@/lib/bunny", () => ({
  signedStreamUrl: (url: string) => url,
  streamUrls: (guid: string) => ({
    hls: `https://cdn.example/${guid}/playlist.m3u8`,
    thumbnail: `https://cdn.example/${guid}/thumbnail.jpg`,
    preview: `https://cdn.example/${guid}/preview.webp`,
    iframe: `https://iframe.example/${guid}`,
  }),
}));

vi.mock("@/lib/site", () => ({
  siteUrl: () => "https://www.getnayi.com",
}));

import { assetFingerprintFor } from "./media-fingerprint";

const GUID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const PLAYLIST_URL = `https://cdn.example/${GUID}/playlist.m3u8`;
const SEGMENT_URL = `https://cdn.example/${GUID}/seg0.ts`;

type FakeResponse = {
  ok: boolean;
  headers: { get: (name: string) => string | null };
  body: { getReader: () => { read: () => Promise<{ done: boolean; value?: Uint8Array }>; cancel: () => Promise<void> } };
};

function response(opts: { ok?: boolean; contentType?: string | null; bytes?: Uint8Array }): FakeResponse {
  const bytes = opts.bytes ?? new Uint8Array();
  return {
    ok: opts.ok ?? true,
    headers: {
      get: (name: string) =>
        name.toLowerCase() === "content-type" ? (opts.contentType ?? null) : null,
    },
    body: {
      getReader() {
        let sent = false;
        return {
          read: async () => {
            if (sent) return { done: true };
            sent = true;
            return { done: false, value: bytes };
          },
          cancel: async () => {},
        };
      },
    },
  };
}

const PLAYLIST = new TextEncoder().encode("#EXTM3U\n#EXTINF:2.0,\nseg0.ts\n");

let fetchMock: ReturnType<typeof vi.fn>;

function route(handler: (url: string) => FakeResponse) {
  fetchMock = vi.fn(async (url: string) => handler(String(url)));
  vi.stubGlobal("fetch", fetchMock);
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe("assetFingerprintFor", () => {
  it("returns null when the playlist is not readable", async () => {
    route(() => response({ ok: false, contentType: "application/vnd.apple.mpegurl" }));
    expect(await assetFingerprintFor(GUID, { storageSize: 100, lengthSeconds: 5 })).toBeNull();
  });

  it("returns null when the playlist is not a playlist", async () => {
    route(() => response({ contentType: "text/html", bytes: PLAYLIST }));
    expect(await assetFingerprintFor(GUID, { storageSize: 100, lengthSeconds: 5 })).toBeNull();
  });

  it("sends the canonical referer on both hops", async () => {
    route((url) =>
      url === PLAYLIST_URL
        ? response({ contentType: "application/vnd.apple.mpegurl", bytes: PLAYLIST })
        : response({ contentType: "video/mp4", bytes: new Uint8Array([1, 2, 3]) }),
    );

    await assetFingerprintFor(GUID, { storageSize: 100, lengthSeconds: 5 });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const call of fetchMock.mock.calls) {
      expect((call[1] as { headers: Record<string, string> }).headers.Referer).toBe(
        "https://www.getnayi.com/",
      );
    }
  });

  it("resolves the first media segment against the playlist URL", async () => {
    route((url) =>
      url === PLAYLIST_URL
        ? response({ contentType: "application/vnd.apple.mpegurl", bytes: PLAYLIST })
        : response({ contentType: "video/mp4", bytes: new Uint8Array([9]) }),
    );

    await assetFingerprintFor(GUID, { storageSize: 100, lengthSeconds: 5 });

    expect(fetchMock.mock.calls[1][0]).toBe(SEGMENT_URL);
  });

  it("returns null rather than reading an oversized segment", async () => {
    const oversized = new Uint8Array(2 * 1024 * 1024 + 1);
    route((url) =>
      url === PLAYLIST_URL
        ? response({ contentType: "application/vnd.apple.mpegurl", bytes: PLAYLIST })
        : response({ contentType: "video/mp4", bytes: oversized }),
    );

    expect(await assetFingerprintFor(GUID, { storageSize: 100, lengthSeconds: 5 })).toBeNull();
  });

  it("returns null when the segment is not media", async () => {
    route((url) =>
      url === PLAYLIST_URL
        ? response({ contentType: "application/vnd.apple.mpegurl", bytes: PLAYLIST })
        : response({ contentType: "text/html", bytes: new Uint8Array([1]) }),
    );

    expect(await assetFingerprintFor(GUID, { storageSize: 100, lengthSeconds: 5 })).toBeNull();
  });

  it("returns a stable digest of segment bytes, size and duration", async () => {
    const segment = new Uint8Array([0, 1, 2, 250]);
    route((url) =>
      url === PLAYLIST_URL
        ? response({ contentType: "application/vnd.apple.mpegurl", bytes: PLAYLIST })
        : response({ contentType: "video/mp4", bytes: segment }),
    );

    const first = await assetFingerprintFor(GUID, { storageSize: 4096, lengthSeconds: 12 });
    const second = await assetFingerprintFor(GUID, { storageSize: 4096, lengthSeconds: 12 });
    const differentLength = await assetFingerprintFor(GUID, { storageSize: 4096, lengthSeconds: 13 });

    const expected = createHash("sha256")
      .update(Buffer.from(segment))
      .update("4096")
      .update("12")
      .digest("hex");

    expect(first).toBe(expected);
    expect(second).toBe(first);
    expect(differentLength).not.toBe(first);
  });
});
