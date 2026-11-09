export const HLS_CONFIG_DEFAULTS = {
  enableWorker: true,
  lowLatencyMode: false,
  backBufferLength: 30,
  maxBufferLength: 30,
  maxMaxBufferLength: 60,
  startLevel: -1,
  capLevelToPlayerSize: true,
  abrEwmaDefaultEstimate: 500_000,
} as const;

type Widen<T> = T extends string ? string : T extends number ? number : T extends boolean ? boolean : T;

// The defaults are `as const` (literal) so the conservative baseline is visible
// in the type. Overrides and the merged result use the WIDENED kinds — a caller
// may opt into lowLatencyMode: true / shorter backBufferLength — so lift the
// literals to their primitives for the public surface.
export type HlsConfigValues = {
  [K in keyof typeof HLS_CONFIG_DEFAULTS]: Widen<(typeof HLS_CONFIG_DEFAULTS)[K]>;
};

export function createHlsConfig(overrides?: Partial<HlsConfigValues>): HlsConfigValues {
  return { ...HLS_CONFIG_DEFAULTS, ...overrides };
}

export type HlsNetworkHint = {
  effectiveType?: string;
  downlinkMbps?: number;
};

/**
 * Conservative ABR starting level for constrained networks. hls.js still
 * adapts from here; the hint only stops a weak connection from opening with
 * the highest rendition.
 */
export function hlsConfigForNetwork(network: HlsNetworkHint): Partial<HlsConfigValues> {
  const et = network.effectiveType;
  if (et === "slow-2g" || et === "2g") return { startLevel: 0 };
  const down = network.downlinkMbps;
  if (typeof down === "number" && Number.isFinite(down) && down < 0.6) return { startLevel: 0 };
  return {};
}
