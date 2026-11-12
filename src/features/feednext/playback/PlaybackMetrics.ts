export const REBUFFER_EVENT_THRESHOLD_MS = 300;

export type PlaybackMetrics = {
  noteFirstFrame(): void;
  firstFrameMs(): number | null;
  noteStallStart(): void;
  noteStallEnd(): void;
  totalStallMs(): number;
};

export function createPlaybackMetrics(): PlaybackMetrics {
  const start = Date.now();
  let firstFrame: number | null = null;
  let stallStart: number | null = null;
  let stallTotal = 0;

  return {
    noteFirstFrame() {
      if (firstFrame !== null) return;
      firstFrame = Date.now() - start;
    },
    firstFrameMs() {
      return firstFrame;
    },
    noteStallStart() {
      if (stallStart === null) stallStart = Date.now();
    },
    noteStallEnd() {
      if (stallStart === null) return;
      stallTotal += Date.now() - stallStart;
      stallStart = null;
    },
    totalStallMs() {
      return stallTotal;
    },
  };
}
