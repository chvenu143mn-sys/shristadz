/**
 * Delivery state machine — single source of truth for the notification
 * delivery ledger, mirrored by SQL in `202610310003_delivery_ledger.sql`.
 *
 * `push_delivery_queue` (existing, per notification+user) keeps its own
 * legacy states. This machine describes `notification_deliveries`
 * (new, per notification+device), which is the finer-grained record.
 *
 * Legal transitions:
 *
 *   PENDING ──claim──> PROCESSING ──ok────> ACCEPTED
 *      ▲                   │
 *      │                   ├──retryable──> RETRY_PENDING ──> PENDING
 *      │                   ├──terminal───> FAILED
 *      │                   └──skip───────> SUPPRESSED
 *      └──lease expiry───────────────────┘  (recovery)
 *
 *   Any non-terminal state may become EXPIRED once the notification's
 *   age exceeds its TTL.
 */
export const DELIVERY_STATES = [
  "PENDING",
  "PROCESSING",
  "ACCEPTED",
  "RETRY_PENDING",
  "FAILED",
  "SUPPRESSED",
  "EXPIRED",
] as const;

export type DeliveryState = (typeof DELIVERY_STATES)[number];

export const TERMINAL_DELIVERY_STATES: readonly DeliveryState[] = [
  "ACCEPTED",
  "FAILED",
  "SUPPRESSED",
  "EXPIRED",
];

const TRANSITIONS: Record<DeliveryState, readonly DeliveryState[]> = {
  PENDING: ["PROCESSING", "EXPIRED", "SUPPRESSED"],
  PROCESSING: ["ACCEPTED", "RETRY_PENDING", "FAILED", "SUPPRESSED", "PENDING", "EXPIRED"],
  RETRY_PENDING: ["PENDING", "FAILED", "EXPIRED", "SUPPRESSED"],
  // ACCEPTED has no outgoing transitions. It is in TERMINAL_DELIVERY_STATES,
  // and the prose above says only NON-terminal states may become EXPIRED.
  // This entry used to read ["EXPIRED"], which contradicted both — and the SQL
  // sweep agrees with the prose: expire_stale_notification_deliveries() filters
  // to PENDING/RETRY_PENDING/PROCESSING and never touches an accepted row.
  // Expiring an ACCEPTED delivery is meaningless anyway: the provider already
  // took the message; there is nothing left to time out.
  ACCEPTED: [],
  FAILED: [],
  SUPPRESSED: [],
  EXPIRED: [],
};

export function isTerminalDeliveryState(state: DeliveryState): boolean {
  return TERMINAL_DELIVERY_STATES.includes(state);
}

export function canTransition(from: DeliveryState, to: DeliveryState): boolean {
  return TRANSITIONS[from].includes(to);
}

export const MAX_DELIVERY_ATTEMPTS = 5;

/**
 * Exponential backoff with full jitter, capped. Mirrors the existing
 * push_delivery_queue behaviour (2^attempts minutes, capped at 60).
 */
export function backoffSeconds(attempt: number, random: () => number = Math.random): number {
  const baseMinutes = Math.min(2 ** Math.min(Math.max(attempt, 1), 6), 60);
  const capped = Math.min(baseMinutes * 60, 3600);
  return Math.floor(capped * (0.5 + 0.5 * random()));
}

/**
 * Classifies a provider HTTP status into a retry decision.
 * 404/410 mean the device registration is gone for good; 429 and 5xx are
 * worth retrying; other 4xx are terminal because we sent a bad request.
 *
 * status 0 is not an HTTP status: it is the sentinel for "the request never
 * reached the provider" (network failure, DNS failure, failed auth exchange).
 * That is transient by nature, so it retries. Without this branch a transient
 * network blip would be recorded as a terminal FAILED.
 */
export function classifyProviderStatus(status: number): {
  retryable: boolean;
  invalidateDevice: boolean;
} {
  if (status === 0) return { retryable: true, invalidateDevice: false };
  if (status === 404 || status === 410) return { retryable: false, invalidateDevice: true };
  if (status === 429) return { retryable: true, invalidateDevice: false };
  if (status >= 500) return { retryable: true, invalidateDevice: false };
  if (status >= 400) return { retryable: false, invalidateDevice: false };
  return { retryable: false, invalidateDevice: false };
}
