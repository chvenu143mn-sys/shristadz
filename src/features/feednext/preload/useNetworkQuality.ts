"use client";

import { useEffect, useState } from "react";
import type { NetworkQuality } from "./PreloadPolicy";

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
  addEventListener?: (type: "change", listener: () => void) => void;
  removeEventListener?: (type: "change", listener: () => void) => void;
}

function readConnection(): NetworkInformationLike | null {
  if (typeof navigator === "undefined") return null;
  const conn = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  return conn ? { ...conn } : null;
}

export function useNetworkQuality(): { dataSaver: boolean; network: NetworkQuality } {
  // Read synchronously so the first render already carries measured values —
  // otherwise the policy would see an all-undefined network on the first
  // frame and preload once before the measurement arrives.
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
    network: {
      saveData: info?.saveData,
      effectiveType: info?.effectiveType,
      downlinkMbps: typeof info?.downlink === "number" ? info.downlink : undefined,
    },
  };
}
