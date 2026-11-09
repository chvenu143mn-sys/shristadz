"use client";

// Shared, module-level playback state for the feed: VideoSurface reports the
// active slide's real playing/paused state here, and FeedNextClient reads it
// to feed the preload policy a truthful isPlaying (a paused feed must not
// preheat the next video).
let playing = false;
const listeners = new Set<(v: boolean) => void>();

export function reportPlayback(v: boolean): void {
  if (playing === v) return;
  playing = v;
  for (const l of [...listeners]) l(v);
}

export function getPlayback(): boolean {
  return playing;
}

export function subscribePlayback(cb: (v: boolean) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
