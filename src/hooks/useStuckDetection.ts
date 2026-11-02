"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { analytics } from "@/services/analytics";

/**
 * Stuck-user detection: after STUCK_THRESHOLD_MS without any interaction,
 * surface a prompt with two options (reload / "I'm fine") plus a feedback path.
 *
 * Deliberate guards so calm usage never reads as "stuck":
 * - the feed (/feed) is excluded - watching reels hands-off is normal;
 * - active video playback counts as engagement;
 * - a focused field or a hidden tab pauses detection;
 * - the idle event fires once per idle streak, not on every poll tick;
 * - "I'm fine" silences the prompt until the next real interaction.
 *
 * Logic lives here (no JSX); the prompt UI is StuckUserDetector.tsx.
 */

const STUCK_THRESHOLD_MS = 30_000;
const CHECK_INTERVAL_MS = 5_000;
const SILENT_PATHS = ["/", "/feed"];

const INTERACTION_EVENTS: (keyof DocumentEventMap)[] = [
  "click",
  "scroll",
  "keydown",
  "touchstart",
  "touchmove",
  "pointerdown",
  "pointermove",
];

export type StuckState = { path: string; idleMs: number };
export type StuckReport = "reload" | "feedback" | "dismiss";

const STUCK_ACK_KEY = "gn_stuck_acked";

function readAcked(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return sessionStorage.getItem(STUCK_ACK_KEY) === "1";
  } catch {
    return false;
  }
}

function clearAck() {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(STUCK_ACK_KEY);
  } catch {}
}

export function useStuckDetection(): {
  stuck: StuckState | null;
  dismiss: () => void;
  report: (action: StuckReport) => void;
} {
  const [stuck, setStuck] = useState<StuckState | null>(null);
  const lastInteraction = useRef(0);
  const reported = useRef(false);
  const acknowledgedRef = useRef(false);

  useEffect(() => {
    acknowledgedRef.current = readAcked();
  }, []);

  useEffect(() => {
    lastInteraction.current = Date.now();

    const bump = () => {
      lastInteraction.current = Date.now();
      reported.current = false;
      acknowledgedRef.current = false;
      clearAck();
      setStuck(null);
    };
    INTERACTION_EVENTS.forEach((e) => document.addEventListener(e, bump, { passive: true }));

    const timer = setInterval(() => {
      if (acknowledgedRef.current) return;
      if (document.visibilityState === "hidden") return;
      const path = window.location.pathname;
      if (SILENT_PATHS.some((p) => path === p || path.startsWith(`${p}/`))) return;
      const playing = document.querySelector<HTMLVideoElement>("video");
      if (playing && !playing.paused && !playing.ended) return;
      if (document.querySelector("input:focus, textarea:focus, [contenteditable]:focus")) return;

      const idleMs = Date.now() - lastInteraction.current;
      if (idleMs < STUCK_THRESHOLD_MS) return;

      if (!reported.current) {
        reported.current = true;
        analytics.track({ name: "user_idle", properties: { path, idleMs } });
      }
      setStuck((prev) => prev ?? { path, idleMs });
    }, CHECK_INTERVAL_MS);

    return () => {
      INTERACTION_EVENTS.forEach((e) => document.removeEventListener(e, bump));
      clearInterval(timer);
    };
  }, []);

  const report = useCallback((action: StuckReport) => {
    const path = typeof window !== "undefined" ? window.location.pathname : "unknown";
    analytics.track({ name: "user_stuck_reported", properties: { path, action } });
  }, []);

  const dismiss = useCallback(() => {
    acknowledgedRef.current = true;
    try {
      sessionStorage.setItem(STUCK_ACK_KEY, "1");
    } catch {}
    setStuck(null);
  }, []);

  return { stuck, dismiss, report };
}
