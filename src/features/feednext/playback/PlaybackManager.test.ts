import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  activeSessionCount,
  createHlsSession,
  destroyAllSessions,
  getHlsConstructor,
} from "./PlaybackManager";

const h = vi.hoisted(() => ({ instances: [] as any[] }));

class FakeHls {
  static isSupported() {
    return true;
  }
  static Events = { ERROR: "hlsError", MANIFEST_PARSED: "manifestParsed" } as const;
  static ErrorTypes = { NETWORK_ERROR: "networkError", MEDIA_ERROR: "mediaError" } as const;
  handlers: Record<string, (e?: unknown, d?: unknown) => void> = {};
  source?: string;
  destroyed = false;
  constructor() {
    h.instances.push(this);
  }
  loadSource(url: string) {
    this.source = url;
  }
  attachMedia() {}
  startLoad() {}
  recoverMediaError() {}
  destroy() {
    this.destroyed = true;
  }
  on(type: string, cb: (e?: unknown, d?: unknown) => void) {
    this.handlers[type] = cb;
  }
}

vi.mock("hls.js", () => ({ default: FakeHls }));

function makeVideo() {
  return document.createElement("video") as HTMLVideoElement;
}

beforeEach(() => {
  h.instances.length = 0;
  destroyAllSessions();
});

afterEach(() => {
  destroyAllSessions();
});

describe("PlaybackManager", () => {
  it("memoizes the hls.js import", async () => {
    const a = getHlsConstructor();
    const b = getHlsConstructor();
    expect(a).toBe(b);
    expect(await a).toBe(FakeHls);
  });

  it("creates a session that loads and attaches the source", async () => {
    const video = makeVideo();
    const session = await createHlsSession({ video, src: "https://cdn.test/v1/playlist.m3u8?token=t" });
    expect(session).toBeTruthy();
    expect(h.instances.length).toBe(1);
    expect(h.instances[0].source).toContain("v1/playlist.m3u8");
    expect(activeSessionCount()).toBe(1);
  });

  it("returns null when HLS is unsupported", async () => {
    const original = FakeHls.isSupported;
    FakeHls.isSupported = () => false;
    try {
      const session = await createHlsSession({ video: makeVideo(), src: "x.m3u8" });
      expect(session).toBeNull();
    } finally {
      FakeHls.isSupported = original;
    }
  });

  it("fires onFatal once after exhausting media retries, then destroys", async () => {
    const video = makeVideo();
    const fatal = vi.fn();
    const session = await createHlsSession({ video, src: "x.m3u8", onFatal: fatal });
    const inst = h.instances[0];
    const err = { fatal: true, type: "mediaError", response: { code: 403 }, details: "banned" };
    inst.handlers["hlsError"](undefined, err);
    inst.handlers["hlsError"](undefined, err);
    expect(fatal).not.toHaveBeenCalled();
    inst.handlers["hlsError"](undefined, err);
    expect(fatal).toHaveBeenCalledTimes(1);
    expect(fatal).toHaveBeenCalledWith({ type: "mediaError", code: 403, details: "banned" });
    expect(inst.destroyed).toBe(true);
    expect(activeSessionCount()).toBe(0);
    expect(() => session!.destroy()).not.toThrow();
  });

  it("fails immediately for failFastCodes without retrying", async () => {
    const fatal = vi.fn();
    await createHlsSession({
      video: makeVideo(),
      src: "x.m3u8",
      failFastCodes: [403],
      onFatal: fatal,
    });
    const inst = h.instances[0];
    inst.handlers["hlsError"](undefined, {
      fatal: true,
      type: "networkError",
      response: { code: 403 },
    });
    expect(fatal).toHaveBeenCalledTimes(1);
    expect(fatal).toHaveBeenCalledWith({ type: "networkError", code: 403 });
    expect(inst.destroyed).toBe(true);
  });

  it("calls onManifestParsed when the manifest is parsed", async () => {
    const parsed = vi.fn();
    await createHlsSession({ video: makeVideo(), src: "x.m3u8", onManifestParsed: parsed });
    h.instances[0].handlers["manifestParsed"]();
    expect(parsed).toHaveBeenCalledTimes(1);
  });

  it("destroy() releases the session and hls instance", async () => {
    const session = await createHlsSession({ video: makeVideo(), src: "x.m3u8" });
    expect(activeSessionCount()).toBe(1);
    session!.destroy();
    expect(h.instances[0].destroyed).toBe(true);
    expect(activeSessionCount()).toBe(0);
  });

  it("destroyAllSessions releases everything", async () => {
    await createHlsSession({ video: makeVideo(), src: "a.m3u8" });
    await createHlsSession({ video: makeVideo(), src: "b.m3u8" });
    expect(activeSessionCount()).toBe(2);
    destroyAllSessions();
    expect(activeSessionCount()).toBe(0);
    expect(h.instances.every((i) => i.destroyed)).toBe(true);
  });
});
