"use client";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";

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
  const reg = await navigator.serviceWorker.register("/sw.js", {
    scope: "/",
  });
  const ready = navigator.serviceWorker.ready;
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(
      () => reject(new Error("Service worker registration timed out")),
      10_000
    )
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

let cachedServerKey: string | null = null;

async function resolveVapidPublicKey(): Promise<string> {
  if (VAPID_PUBLIC_KEY) return VAPID_PUBLIC_KEY;
  if (cachedServerKey !== null) return cachedServerKey;
  try {
    const res = await fetch("/api/push/vapid-public-key", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { publicKey: string | null };
      cachedServerKey = data.publicKey ?? "";
    } else {
      cachedServerKey = "";
    }
  } catch {
    cachedServerKey = "";
  }
  return cachedServerKey;
}

export async function subscribeToPush(): Promise<PushSubscription | null> {
  const permission = await requestPermission();
  if (permission !== "granted") return null;

  const reg = await registerServiceWorker();

  let subscription = await reg.pushManager.getSubscription();
  if (subscription) return subscription;

  const vapidKey = await resolveVapidPublicKey();

  if (!vapidKey) {
    console.warn("VAPID public key unavailable — cannot subscribe for push");
    return null;
  }

  const applicationServerKey = urlBase64ToUint8Array(vapidKey).buffer as ArrayBuffer;
  subscription = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey,
  });

  return subscription;
}

export async function unsubscribeFromPush(): Promise<boolean> {
  const reg = await navigator.serviceWorker.ready;
  const subscription = await reg.pushManager.getSubscription();
  if (!subscription) return false;

  const endpoint = subscription.endpoint;
  const success = await subscription.unsubscribe();

  if (success) {
    await fetch("/api/push/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint }),
    });
  }

  return success;
}

export async function sendSubscriptionToBackend(
  subscription: PushSubscription
): Promise<{ ok: boolean; error?: string }> {
  const json = subscription.toJSON();
  const keys = json.keys;
  if (!keys?.p256dh || !keys?.auth) {
    return { ok: false, error: "Missing subscription keys" };
  }

  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: subscription.endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
    }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    return { ok: false, error: data.error || "Failed to register subscription" };
  }

  return { ok: true };
}
