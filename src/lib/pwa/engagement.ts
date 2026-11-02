"use client";

const WATCH_KEY = "getnayi-watch-count";
const LIKE_KEY = "getnayi-liked-once";
export const INSTALL_WATCH_THRESHOLD = 3;
export const ENGAGED_EVENT = "getnayi:engaged";

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // safeSet exists precisely to absorb storage failures  -  engagement counting must never throw into a caller.
  }
}

export function isEngagedForInstall(): boolean {
  if (typeof window === "undefined") return false;
  if (safeGet(LIKE_KEY) === "1") return true;
  return Number(safeGet(WATCH_KEY) || 0) >= INSTALL_WATCH_THRESHOLD;
}

function emitEngaged() {
  window.dispatchEvent(new Event(ENGAGED_EVENT));
}

export function recordVideoWatched() {
  if (typeof window === "undefined") return;
  const next = Number(safeGet(WATCH_KEY) || 0) + 1;
  safeSet(WATCH_KEY, String(next));
  if (next === INSTALL_WATCH_THRESHOLD || safeGet(LIKE_KEY) === "1") emitEngaged();
}

export function recordLiked() {
  if (typeof window === "undefined") return;
  if (safeGet(LIKE_KEY) === "1") return;
  safeSet(LIKE_KEY, "1");
  emitEngaged();
}
