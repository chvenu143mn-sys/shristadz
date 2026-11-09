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

export function useNetworkQuality(): { dataSaver: boolean; network: NetworkQuality } {
  const [info, setInfo] = useState<NetworkInformationLike | null>(null);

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
