"use client";

const ENV_VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";

let cachedServerKey: string | null = null;
let cachedServerKeyPromise: Promise<string> | null = null;

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function getPermissionState(): NotificationPermission | "unsupported" {
  if (!isPushSupported()) return "unsupported";
  return Notification.permission;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration> {
  // Force a fresh, versioned registration so the v7 SW replaces any cached v6 worker.
  const reg = await navigator.serviceWorker.register("/sw.js", {
    scope: "/",
    updateViaCache: "none",
  });
  const ready = navigator.serviceWorker.ready;
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("Service worker registration timed out")), 10_000)
  );
  return Promise.race([ready.then(() => reg), timeout]);
}

export async function getExistingSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

export async function requestPermission(): Promise<NotificationPermission> {
  if (!isPushSupported()) return "denied";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  return Notification.requestPermission();
}

async function fetchServerVapidKey(): Promise<string> {
  if (cachedServerKey !== null) return cachedServerKey;
  if (cachedServerKeyPromise) return cachedServerKeyPromise;
  cachedServerKeyPromise = (async () => {
    try {
      const res = await fetch("/api/push/vapid-public-key", {
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) throw new Error(`vapid API ${res.status}`);
      const data = (await res.json()) as { publicKey: string | null };
      cachedServerKey = data.publicKey ?? "";
    } catch (e) {
      cachedServerKey = "";
    } finally {
      cachedServerKeyPromise = null;
    }
    return cachedServerKey;
  })();
  return cachedServerKeyPromise;
}

export async function ensureVapidKeyLoaded(): Promise<string> {
  if (ENV_VAPID_PUBLIC_KEY) return ENV_VAPID_PUBLIC_KEY;
  return fetchServerVapidKey();
}

export async function subscribeToPush(): Promise<PushSubscription> {
  if (!isPushSupported()) {
    throw new Error("Push is not supported on this device/browser.");
  }

  const permission = await requestPermission();
  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "Notifications are blocked. Open your browser site settings and allow notifications."
        : "Notification permission was not granted."
    );
  }

  // Make sure the right service worker is active before subscribing.
  const reg = await registerServiceWorker();

  const existing = await reg.pushManager.getSubscription();
  if (existing) return existing;

  const vapidKey = await ensureVapidKeyLoaded();
  if (!vapidKey) {
    throw new Error("VAPID public key unavailable  -  try again in a few seconds.");
  }

  let applicationServerKey: ArrayBuffer;
  try {
    applicationServerKey = urlBase64ToUint8Array(vapidKey).buffer as ArrayBuffer;
  } catch (e) {
    throw new Error(`Invalid VAPID public key: ${(e as Error).message}`);
  }

  // The actual browser API call. This is the one that can throw NotAllowedError,
  // AbortError, InvalidStateError, etc.  -  and we want to surface them all.
  return await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey,
  });
}

export async function unsubscribeFromPush(): Promise<boolean> {
  const reg = await navigator.serviceWorker.ready;
  const subscription = await reg.pushManager.getSubscription();
  if (!subscription) return false;

  const endpoint = subscription.endpoint;
  const success = await subscription.unsubscribe();

  if (success) {
    try {
      await fetch("/api/push/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint }),
        signal: AbortSignal.timeout(8_000),
      });
    } catch {
      // ignore  -  best effort
    }
  }

  return success;
}

export async function sendSubscriptionToBackend(
  subscription: PushSubscription
): Promise<{ ok: boolean; error?: string }> {
  const json = subscription.toJSON();
  const keys = json.keys;
  if (!keys?.p256dh || !keys?.auth) {
    return { ok: false, error: "Subscription is missing encryption keys" };
  }

  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: subscription.endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
    }),
    signal: AbortSignal.timeout(8_000),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    return { ok: false, error: data.error || `Subscribe failed (HTTP ${res.status})` };
  }

  return { ok: true };
}

export function explainPushError(err: unknown): string {
  if (!err) return "Unknown error";
  const msg = (err as Error)?.message ?? String(err);
  // Surface the most common Chrome Android failure modes in plain English
  if (/abort/i.test(msg)) {
    return "The browser aborted the subscription. Close other Getnayi tabs and try again.";
  }
  if (/notallowed|user activation|not allowed/i.test(msg)) {
    return "The browser blocked the request. Tap the Enable button directly (no popup blocker).";
  }
  if (/invalidstate|state/i.test(msg)) {
    return "Push state is invalid. Reload the page and try again.";
  }
  if (/permission/i.test(msg)) {
    return msg;
  }
  if (/vapid/i.test(msg)) {
    return msg;
  }
  return msg;
}
