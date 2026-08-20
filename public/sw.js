const GETNAYI_ORIGIN = "https://www.getnayi.com";

const ALLOWED_ROUTES = [
  "/feed",
  "/discover",
  "/activity",
  "/profile",
  "/settings",
  "/legal",
  "/u/",
  "/video/",
  "/brand/",
  "/category/",
  "/creator/",
  "/search",
  "/trending",
  "/notifications",
];

function isAllowedUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.origin !== GETNAYI_ORIGIN) return false;
    return ALLOWED_ROUTES.some((r) => parsed.pathname.startsWith(r));
  } catch {
    return false;
  }
}

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload;
  try {
    payload = event.data.json();
  } catch {
    payload = {
      title: "Getnayi",
      body: event.data.text(),
      url: "/activity",
    };
  }

  const title = payload.title || "Getnayi";
  const body = payload.body || "";
  const url = payload.url || "/activity";
  const notificationId = payload.notificationId || null;
  const type = payload.type || "SYSTEM";

  const options = {
    body,
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: notificationId || `getnayi-${type}`,
    renotify: true,
    data: {
      url: isAllowedUrl(url) ? url : "/activity",
      notificationId,
      type,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const data = event.notification.data || {};
  let targetUrl = data.url || "/activity";

  if (!isAllowedUrl(targetUrl)) {
    targetUrl = "/activity";
  }

  const fullUrl = new URL(targetUrl, GETNAYI_ORIGIN).href;

  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (
            client.url.includes(GETNAYI_ORIGIN) &&
            "focus" in client
          ) {
            client.focus();
            client.navigate(fullUrl);
            return;
          }
        }
        return clients.openWindow(fullUrl);
      })
  );
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      const subscription = await self.registration.pushManager.subscribe(
        event.oldSubscription ? event.oldSubscription.options : event.subscription.options
      );

      const p256dh = subscription.toJSON().keys.p256dh;
      const auth = subscription.toJSON().keys.auth;

      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: subscription.endpoint,
          p256dh,
          auth,
        }),
      });
    })()
  );
});
