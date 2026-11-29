"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

export type NetworkQuality = {
  saveData?: boolean;
  effectiveType?: string;
  downlinkMbps?: number;
};

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
  addEventListener?: (type: "change", listener: () => void) => void;
  removeEventListener?: (type: "change", listener: () => void) => void;
}

const LOW_BANDWIDTH_MBPS = 0.3;
const SLOW_EFFECTIVE_TYPES = new Set(["slow-2g", "2g"]);

function readConnection(): NetworkInformationLike | null {
  if (typeof navigator === "undefined") return null;
  const conn = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  return conn ? { ...conn } : null;
}

function toQuality(info: NetworkInformationLike | null): NetworkQuality {
  return {
    saveData: info?.saveData,
    effectiveType: info?.effectiveType,
    downlinkMbps: typeof info?.downlink === "number" ? info.downlink : undefined,
  };
}

/**
 * True when the connection should not be treated as broadband: the user asked
 * for reduced data, the browser reports 2G, or measured downlink is under
 * ~0.3 Mbps. Unknown connections are NOT constrained — the vast majority of
 * sessions have no Network Information API and we must not degrade them.
 */
export function isConstrainedNetwork(quality: NetworkQuality): boolean {
  if (quality.saveData) return true;
  const et = quality.effectiveType;
  if (et && SLOW_EFFECTIVE_TYPES.has(et)) return true;
  const down = quality.downlinkMbps;
  if (typeof down === "number" && Number.isFinite(down) && down <= LOW_BANDWIDTH_MBPS) return true;
  return false;
}

/** One-off read for non-React callers (event handlers, fetch kick-offs). */
export function readNetworkQuality(): NetworkQuality {
  return toQuality(readConnection());
}

/** One-off read for non-React callers. Unknown connections are not constrained. */
export function isNetworkConstrainedNow(): boolean {
  return isConstrainedNetwork(readNetworkQuality());
}

export function useNetworkQuality(): { dataSaver: boolean; network: NetworkQuality } {
  // Read synchronously so the first render already carries measured values —
  // otherwise a caller would see an all-undefined network on the first frame
  // and act once before the measurement arrives.
  const [info, setInfo] = useState<NetworkInformationLike | null>(readConnection);

  useEffect(() => {
    const nav = navigator as Navigator & { connection?: NetworkInformationLike };
    if (!nav.connection) return;
    const update = () => setInfo({ ...nav.connection });
    update();
    nav.connection.addEventListener?.("change", update);
    return () => nav.connection?.removeEventListener?.("change", update);
  }, []);

  return {
    dataSaver:
      typeof navigator !== "undefined" &&
      Boolean((navigator as { connection?: { saveData?: boolean } }).connection?.saveData),
    network: toQuality(info),
  };
}

/** Reactive version of `isConstrainedNetwork` for render paths. */
function subscribeToConnection(onChange: () => void): () => void {
  if (typeof navigator === "undefined") return () => {};
  const nav = navigator as Navigator & { connection?: NetworkInformationLike };
  nav.connection?.addEventListener?.("change", onChange);
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    nav.connection?.removeEventListener?.("change", onChange);
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function constrainedSnapshot(): boolean {
  return isNetworkConstrainedNow();
}

/**
 * Hydration-safe: the server (and the first client paint) always answers
 * `false`, then the real reading lands as an external-store update. Reading
 * `navigator.connection` inside render would otherwise produce a srcset/sizes
 * mismatch on every constrained visit.
 */
export function useConstrainedNetwork(): boolean {
  return useSyncExternalStore(subscribeToConnection, constrainedSnapshot, () => false);
}
