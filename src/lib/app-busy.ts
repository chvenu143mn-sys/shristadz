"use client";

/**
 * Marks global busy work that a silent app reload must not interrupt
 * (e.g. a video upload in flight). Ref-counted so overlapping tasks compose.
 */
let busyCount = 0;

export function setAppBusy(on: boolean) {
  busyCount = Math.max(0, busyCount + (on ? 1 : -1));
}

export function isAppBusy(): boolean {
  return busyCount > 0;
}
