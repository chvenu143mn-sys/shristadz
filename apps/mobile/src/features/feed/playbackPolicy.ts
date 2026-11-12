/**
 * Network-gating policy for proactive preloading of the next video, ported
 * from the web app as pure logic. No React, no device APIs — the caller feeds
 * in whatever network info the platform exposes.
 *
 * Rule (matching web behavior):
 * - Require: hasNext, isPlaying, sufficientlyBuffered.
 * - Deny: dataSaver/saveData (both the top-level flag and the network-level
 *   report), effectiveType slow-2g/2g, downlink < 0.3 Mbps.
 * - Deny when there is no network info at all (undefined/null) or when the
 *   network object is present but has no usable signal (all-undefined) —
 *   no information means do not speculate.
 */

export const FORWARD_BUFFER_TARGET_SECONDS = 8;

export interface PlaybackNetworkInfo {
  /** OS-level data saver / low-data mode. */
  dataSaver?: boolean;
  /** Network Information API effectiveType, e.g. "4g", "2g", "slow-2g". */
  effectiveType?: string;
  /** Network Information API downlink in megabits per second. */
  downlink?: number;
}

export interface ShouldPreloadNextInput {
  hasNext: boolean;
  isPlaying: boolean;
  sufficientlyBuffered: boolean;
  dataSaver: boolean;
  network: PlaybackNetworkInfo | null | undefined;
}

export function shouldPreloadNext(input: ShouldPreloadNextInput): boolean {
  if (!input.hasNext) return false;
  if (!input.isPlaying) return false;
  if (!input.sufficientlyBuffered) return false;
  // The web policy denies when EITHER the app-level data-saver flag or the
  // network info reports low-data mode (PreloadPolicy: dataSaver || saveData).
  if (input.dataSaver || input.network?.dataSaver) return false;

  const network = input.network;
  if (!network) return false;

  const effectiveType = typeof network.effectiveType === "string" ? network.effectiveType.toLowerCase() : "";
  const downlink =
    typeof network.downlink === "number" && !Number.isNaN(network.downlink) ? network.downlink : undefined;

  if (effectiveType === "slow-2g" || effectiveType === "2g") return false;
  if (downlink !== undefined && downlink < 0.3) return false;
  if (effectiveType === "" && downlink === undefined) return false;

  return true;
}
