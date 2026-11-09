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
