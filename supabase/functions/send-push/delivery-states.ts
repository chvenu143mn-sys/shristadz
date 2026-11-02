/**
 * Provider status classification.
 *
 * MIRROR of the retry-classification half of
 * `src/lib/notifications/delivery-states.ts`. Kept local because
 * `tsconfig.json` excludes `supabase/functions` and a Deno function cannot
 * resolve the Next.js `@/` alias.
 */

/**
 * Classifies a provider HTTP status into a retry decision.
 *
 * 404/410 mean the device registration is gone for good and must be revoked.
 * 429 and 5xx are worth retrying. Other 4xx are terminal: we sent a bad
 * request, and retrying it would fail identically.
 *
 * status 0 means the request never reached the provider (network/auth error),
 * which is retryable.
 */
export function classifyProviderStatus(status: number): {
  retryable: boolean;
  invalidateDevice: boolean;
} {
  if (status === 404 || status === 410) return { retryable: false, invalidateDevice: true };
  if (status === 0) return { retryable: true, invalidateDevice: false };
  if (status === 429) return { retryable: true, invalidateDevice: false };
  if (status >= 500) return { retryable: true, invalidateDevice: false };
  if (status >= 400) return { retryable: false, invalidateDevice: false };
  return { retryable: false, invalidateDevice: false };
}
