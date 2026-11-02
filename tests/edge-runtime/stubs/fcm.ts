/**
 * Stub for the sender's FCM adapter (`./providers/fcm.ts`).
 *
 * WHY THE ADAPTER IS SUBSTITUTED IN THE HANDLER HARNESS
 * These are two separate concerns with two separate gates:
 *
 *   - `src/lib/notifications/fcm-adapter.test.ts` executes the REAL adapter:
 *     payload shape, the `apns-priority`/`apns-push-type` headers, the RS256
 *     assertion, and the "not configured" inertness.
 *   - this harness executes the REAL handler, and needs to drive the handler's
 *     FCM *branch logic* - status classification, ledger acks, device
 *     invalidation, and the queue outcome - deterministically.
 *
 * Reaching the real adapter from here would require a real RSA key and a
 * stubbed Google token exchange, which would test the adapter twice and the
 * handler's branches not at all. Instead `dispatchFcm` delegates to a factory
 * the test installs, so every provider outcome (ok / terminal 4xx / retryable
 * 429 / not-configured) is exercisable.
 */
export interface FcmDispatchResult {
  ok: boolean;
  status: number;
  messageId?: string;
  error?: string;
  notConfigured?: boolean;
}

export interface FcmMessageInput {
  token: string;
  title: string;
  body: string;
  route: string;
  notificationId: string;
  type: string;
  priority: "normal" | "high";
  collapseKey?: string;
  ttlSeconds: number;
  platform: "ANDROID" | "IOS";
}

export interface DispatchCall {
  devices: Array<{ id: string; token: string; platform: "ANDROID" | "IOS" }>;
  base: Omit<FcmMessageInput, "token" | "platform">;
}

type Factory = (
  call: DispatchCall
) => Array<{ id: string; result: FcmDispatchResult }> | Promise<Array<{ id: string; result: FcmDispatchResult }>>;

/**
 * `isFcmConfigured` is true when a test has installed `__fcmFactory`. The
 * factory itself decides per-device outcomes (ok / 410 / 500 / etc).
 */
export function isFcmConfigured(): boolean {
  return Boolean((globalThis as Record<string, unknown>).__fcmFactory);
}

export async function dispatchFcm(
  devices: Array<{ id: string; token: string; platform: "ANDROID" | "IOS" }>,
  base: Omit<FcmMessageInput, "token" | "platform">
): Promise<Array<{ id: string; result: FcmDispatchResult }>> {
  const factory = (globalThis as Record<string, unknown>).__fcmFactory as Factory | undefined;
  if (!factory) {
    // No factory installed => native path is not configured. Mirrors the real
    // adapter's inert default: nothing throws, every device is "not configured".
    return devices.map((d) => ({
      id: d.id,
      result: { ok: false, status: 0, notConfigured: true, error: "fcm_not_configured" },
    }));
  }
  return await factory({ devices, base });
}

export default { dispatchFcm, isFcmConfigured };
