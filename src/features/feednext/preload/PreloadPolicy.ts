export type NetworkQuality = {
  saveData?: boolean;
  effectiveType?: string;
  downlinkMbps?: number;
};

export type PreloadContext = {
  hasNext: boolean;
  isPlaying: boolean;
  dataSaver: boolean;
  network: NetworkQuality;
};

const LOW_BANDWIDTH_MBPS = 0.3;

export function shouldPreloadNext(ctx: PreloadContext): boolean {
  if (!ctx.hasNext) return false;
  if (ctx.dataSaver || ctx.network.saveData) return false;
  const et = ctx.network.effectiveType;
  if (et === "slow-2g" || et === "2g") return false;
  if (!ctx.isPlaying) return false;
  const down = ctx.network.downlinkMbps;
  if (typeof down === "number" && down > 0 && down < LOW_BANDWIDTH_MBPS) return false;
  return true;
}
