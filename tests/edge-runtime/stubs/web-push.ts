/**
 * Stub for `npm:web-push@3.6.7`.
 *
 * Records every attempt so a test can assert what the sender tried to deliver
 * (endpoint, payload, VAPID details) and script the provider's answer, including
 * the 404/410 "subscription is gone" responses that drive expiry.
 */
export interface SentCall {
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } };
  payload: string;
  options: Record<string, unknown>;
}

export interface WebPushError extends Error {
  statusCode?: number;
}

type Script = (call: SentCall) => void;

function sendNotification(
  subscription: SentCall["subscription"],
  payload: string,
  options: Record<string, unknown>
): Promise<void> {
  const calls = ((globalThis as Record<string, unknown>).__webpushCalls ??= []) as SentCall[];
  const call: SentCall = { subscription, payload, options };
  calls.push(call);

  const script = (globalThis as Record<string, unknown>).__webpushScript as Script | undefined;
  try {
    script?.(call);
  } catch (err) {
    return Promise.reject(err);
  }
  return Promise.resolve();
}

const webpush = { sendNotification, setVapidDetails: () => {} };

export { sendNotification };
export default webpush;
