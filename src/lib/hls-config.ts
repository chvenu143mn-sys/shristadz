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

export function createHlsConfig(
  overrides?: Partial<typeof HLS_CONFIG_DEFAULTS>
): typeof HLS_CONFIG_DEFAULTS {
  return { ...HLS_CONFIG_DEFAULTS, ...overrides };
}
