import type Hls from "hls.js";
import { createHlsConfig, type HlsConfigValues } from "@/lib/hls-config";

/**
 * Centralized HLS playback manager. A single hls.js import is shared by every
 * player, and every session runs the same lifecycle: load → attach → retry
 * policy → fatal callback → destroy. Components own their UI (posters,
 * buffering, telemetry) and delegate all media lifecycle to this module.
 */

let hlsCtorPromise: Promise<typeof Hls> | null = null;

export function getHlsConstructor(): Promise<typeof Hls> {
  if (!hlsCtorPromise) {
    hlsCtorPromise = import("hls.js").then((m) => m.default);
  }
  return hlsCtorPromise;
}

export type HlsFatalResult = {
  type: string;
  code?: number;
  details?: unknown;
};

export type HlsSession = {
  source?: string;
  destroy(): void;
};

export type HlsSessionOptions = {
  video: HTMLVideoElement;
  src: string;
  config?: Partial<HlsConfigValues>;
  onFatal?: (result: HlsFatalResult) => void;
  onManifestParsed?: () => void;
  /** HTTP status codes that fail immediately without retries (e.g. 403/404). */
  failFastCodes?: number[];
};

const NETWORK_MAX_RETRIES = 3;
const MEDIA_MAX_RETRIES = 2;

const activeSessions = new Set<HlsSession>();

export function activeSessionCount(): number {
  return activeSessions.size;
}

export function destroyAllSessions(): void {
  for (const session of [...activeSessions]) session.destroy();
}

/**
 * Creates an HLS session for `video`/`src`. Resolves with a live session, or
 * `null` when MSE/HLS is unsupported (callers then fall back to a native src).
 * Requires is resolved once and reused; `destroy()` (or the fatal path)
 * releases the session and detaches the callback.
 */
export function createHlsSession(options: HlsSessionOptions): Promise<HlsSession | null> {
  const { video, src, config, onFatal, onManifestParsed, failFastCodes } = options;

  return getHlsConstructor().then((HlsCtor) => {
    if (!HlsCtor.isSupported()) return null;

    let netRetries = 0;
    let mediaRetries = 0;
    let destroyed = false;

    const hls = new HlsCtor(createHlsConfig(config));
    const session: HlsSession = {
      source: src,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        activeSessions.delete(session);
        hls.destroy();
      },
    };

    hls.loadSource(src);
    hls.attachMedia(video);

    hls.on(HlsCtor.Events.ERROR, (_event, data: any) => {
      if (destroyed || !data.fatal) return;
      const fail = () => {
        session.destroy();
        onFatal?.({
          type: data.type,
          ...(data.response?.code !== undefined ? { code: data.response.code } : {}),
          ...(data.details !== undefined ? { details: data.details } : {}),
        });
      };
      if (failFastCodes?.includes(data.response?.code)) return fail();
      switch (data.type) {
        case HlsCtor.ErrorTypes.NETWORK_ERROR:
          if (netRetries < NETWORK_MAX_RETRIES) {
            netRetries += 1;
            hls.startLoad();
          } else {
            fail();
          }
          break;
        case HlsCtor.ErrorTypes.MEDIA_ERROR:
          if (mediaRetries < MEDIA_MAX_RETRIES) {
            mediaRetries += 1;
            hls.recoverMediaError();
          } else {
            fail();
          }
          break;
        default:
          fail();
          break;
      }
    });

    if (onManifestParsed) {
      hls.on(HlsCtor.Events.MANIFEST_PARSED, () => onManifestParsed());
    }

    activeSessions.add(session);
    return session;
  });
}
