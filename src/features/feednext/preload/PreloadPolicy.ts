export type NetworkQuality = {
  saveData?: boolean;
  effectiveType?: string;
  downlinkMbps?: number;
};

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

const LOW_BANDWIDTH_MBPS = 0.3;

export function shouldPreloadNext(ctx: PreloadContext): boolean {
  if (!ctx.hasNext) return false;
  if (!ctx.sufficientlyBuffered) return false;
  if (ctx.dataSaver || ctx.network.saveData) return false;
  const et = ctx.network.effectiveType;
  if (et === "slow-2g" || et === "2g") return false;
  if (!ctx.isPlaying) return false;
  const down = ctx.network.downlinkMbps;
  const finiteDown = typeof down === "number" && Number.isFinite(down);
  if (finiteDown && down <= LOW_BANDWIDTH_MBPS) return false;
  // No measured network info (no Network Information API, or not yet read):
  // conservative default — never preload on an unknown connection.
  if (et === undefined && !finiteDown) return false;
  return true;
}
