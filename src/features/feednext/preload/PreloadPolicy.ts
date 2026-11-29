import { isConstrainedNetwork, type NetworkQuality } from "@/lib/network-quality";

export type { NetworkQuality };

export type PreloadContext = {
  hasNext: boolean;
  isPlaying: boolean;
  /** The active video has buffered enough forward data to make preloading the
   *  next one safe (e.g. ≥ 8s ahead). Preloading while the current video is
   *  still starving competes for bandwidth. */
  sufficientlyBuffered: boolean;
  dataSaver: boolean;
  network: NetworkQuality;
};

export function shouldPreloadNext(ctx: PreloadContext): boolean {
  if (!ctx.hasNext) return false;
  if (!ctx.sufficientlyBuffered) return false;
  if (ctx.dataSaver) return false;
  if (isConstrainedNetwork(ctx.network)) return false;
  const et = ctx.network.effectiveType;
  if (!ctx.isPlaying) return false;
  const down = ctx.network.downlinkMbps;
  const finiteDown = typeof down === "number" && Number.isFinite(down);
  // No measured network info (no Network Information API, or not yet read):
  // conservative default — never preload on an unknown connection.
  if (et === undefined && !finiteDown) return false;
  return true;
}
