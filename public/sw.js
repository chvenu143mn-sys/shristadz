const CACHE_VERSION = "v10";
const SHELL_CACHE = `getnayi-shell-${CACHE_VERSION}`;
const STATIC_CACHE = `getnayi-static-${CACHE_VERSION}`;
const IMAGE_CACHE = `getnayi-image-${CACHE_VERSION}`;
const API_CACHE = `getnayi-api-${CACHE_VERSION}`;
const CURRENT_CACHES = [SHELL_CACHE, STATIC_CACHE, IMAGE_CACHE, API_CACHE];

const PRECACHE_URLS = [
  "/offline",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-192-maskable.png",
  "/icons/icon-512-maskable.png",
  "/manifest.json",
];

// Same-origin only: works on localhost, previews, and production alike.
function isAllowedUrl(url) {
  try {
    const parsed = new URL(url, self.location.origin);
    if (parsed.origin !== self.location.origin) return false;
    if (!parsed.pathname.startsWith("/")) return false;
    return ALLOWED_ROUTES.some((r) => parsed.pathname.startsWith(r));
  } catch {
    return false;
  }
}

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
  "/offline",
];

function isMediaRequest(request) {
  const url = request.url;
  return (
    url.includes(".m3u8") ||
    url.includes(".mp4") ||
    url.includes(".ts") ||
    url.includes("mediadelivery.net") ||
    (url.includes("b-cdn.net") && (url.includes("/videos/") || url.includes("/playlist")))
  );
}

function isApiRequest(url) {
  return url.pathname.startsWith("/api/") || url.hostname.includes("supabase.co");
}

function isImageRequest(request) {
  if (request.destination === "image") return true;
  const url = new URL(request.url);
  return (
    url.hostname.includes("b-cdn.net") ||
    (url.hostname.includes("supabase.co") && url.pathname.includes("storage"))
  );
}

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/_next/image") ||
    url.pathname.match(/\.(?:js|css|woff2?|ttf|otf)$/)
  );
}

function isContentHashedAsset(url) {
  if (url.searchParams.has("v")) return false;
  return /-[0-9a-f]{8,}\.(?:js|css)$/.test(url.pathname) || url.pathname.startsWith("/_next/static/media/");
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      try {
        await cache.addAll(PRECACHE_URLS);
      } catch {}
      const urlsToCache = ["/feed", "/feed?source=pwa", "/discover", "/offline"];
      for (const u of urlsToCache) {
        try {
          const res = await fetch(new Request(u, { cache: "no-store" }));
          if (res.ok) await cache.put(u, res.clone());
        } catch {}
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      if (self.registration.navigationPreload) {
        try {
          await self.registration.navigationPreload.enable();
        } catch {}
      }
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => !CURRENT_CACHES.includes(k))
          .filter((k) => k.startsWith("getnayi-"))
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  if (isMediaRequest(request)) return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) {
    if (isImageRequest(request)) {
      event.respondWith(staleWhileRevalidate(request, IMAGE_CACHE));
    }
    return;
  }

  if (request.mode === "navigate" || request.destination === "document") {
    event.respondWith(networkFirstWithOfflineFallback(event));
    return;
  }

  if (isStaticAsset(url)) {
    if (isContentHashedAsset(url)) {
      event.respondWith(cacheFirst(request, STATIC_CACHE));
    } else {
      event.respondWith(networkFirst(request, STATIC_CACHE, 200));
    }
    return;
  }

  if (isImageRequest(request)) {
    event.respondWith(staleWhileRevalidate(request, IMAGE_CACHE));
    return;
  }

  if (isApiRequest(url)) {
    if (url.pathname.startsWith("/api/push/") || url.pathname.includes("/auth/")) return;
    // Never cache personalized endpoints — /api/feed responses embed the
    // viewer's isLiked/isSaved/isFollowing state and must never be replayed.
    if (url.pathname.startsWith("/api/feed")) return;
    event.respondWith(networkFirst(request, API_CACHE, 30));
    return;
  }

  event.respondWith(staleWhileRevalidate(request, SHELL_CACHE));
});

async function networkFirstWithOfflineFallback(event) {
  const request = event.request;
  try {
    const preload = event.preloadResponse ? await event.preloadResponse : undefined;
    const netResponse = preload || (await fetch(request));
    // Only cache successful HTML documents, never redirects or errors.
    if (netResponse.ok && netResponse.status === 200 && netResponse.headers.get("content-type")?.includes("text/html")) {
      try {
        const cache = await caches.open(SHELL_CACHE);
        cache.put(request, netResponse.clone());
      } catch {}
    } else if (netResponse.ok) {
      // For non-HTML (should not happen for document), still cache 200s.
      try {
        const cache = await caches.open(SHELL_CACHE);
        cache.put(request, netResponse.clone());
      } catch {}
    }
    return netResponse;
  } catch {
    // Network failed — try cache, then fallbacks.
    let cached = await caches.match(request);
    if (!cached) cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const url = new URL(request.url);
    // For root or feed, try any feed variant.
    if (url.pathname === "/" || url.pathname === "/feed" || url.searchParams.get("source") === "pwa") {
      const feedFallback =
        (await caches.match("/feed")) || (await caches.match("/feed?source=pwa")) || (await caches.match("/"));
      if (feedFallback) return feedFallback;
    }
    const offline = await caches.match("/offline");
    if (offline) return offline;
    return new Response("Offline \u2014 connect to continue browsing Getnayi.", {
      status: 503,
      headers: { "Content-Type": "text/html" },
    });
  }
}

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    if (cached) return cached;
    throw new Error("Network error");
  }
}

async function networkFirst(request, cacheName, maxEntries) {
  try {
    const response = await fetch(request);
    if (response.ok && response.status === 200) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
      trimCache(cacheName, maxEntries);
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    throw new Error("Network error");
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const fetchPromise = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);
  return cached || (await fetchPromise) || fetch(request);
}

async function trimCache(cacheName, maxEntries) {
  if (!maxEntries) return;
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxEntries) {
    await cache.delete(keys[0]);
  }
}

self.addEventListener("sync", (event) => {
  if (event.tag === "getnayi-sync") {
    event.waitUntil(
      (async () => {
        const clients = await self.clients.matchAll();
        clients.forEach((c) => c.postMessage({ type: "SYNC" }));
      })()
    );
  }
});

self.addEventListener("periodicsync", (event) => {
  if (event.tag === "getnayi-periodic") {
    event.waitUntil(fetch("/api/feed?limit=1").catch(() => {}));
  }
});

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
    icon: "/icons/icon-192.png",
    badge: "/icons/notification-monochrome.png",
    tag: notificationId || `getnayi-${type}`,
    renotify: true,
    timestamp: payload.data && payload.data.createdAt ? Date.parse(payload.data.createdAt) : Date.now(),
    data: {
      url: isAllowedUrl(url) ? url : "/activity",
      notificationId,
      type,
    },
  };

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, options);
      if (notificationId) {
        try {
          await fetch("/api/notifications/track", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ notificationId, eventType: "shown" }),
            keepalive: true,
          });
        } catch {}
      }
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const data = event.notification.data || {};
  let targetUrl = data.url || "/activity";

  if (!isAllowedUrl(targetUrl)) {
    targetUrl = "/activity";
  }

  const fullUrl = new URL(targetUrl, self.location.origin).href;
  const notificationId = data.notificationId;

  event.waitUntil(
    (async () => {
      const promises = [];
      if (notificationId) {
        promises.push(
          fetch("/api/notifications/track", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ notificationId, eventType: "clicked" }),
            keepalive: true,
          }).catch(() => {})
        );
        promises.push(
          fetch("/api/notifications", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ notificationIds: [notificationId] }),
            keepalive: true,
          }).catch(() => {})
        );
      }

      const windowClients = await clients.matchAll({ type: "window", includeUncontrolled: true });
      let matchedClient = null;
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          matchedClient = client;
          break;
        }
      }

      if (matchedClient) {
        promises.push(matchedClient.focus());
        if ("navigate" in matchedClient) {
          try {
            await matchedClient.navigate(fullUrl);
          } catch {
            matchedClient.postMessage({ type: "NAVIGATE", url: fullUrl });
          }
        }
      } else {
        promises.push(clients.openWindow(fullUrl));
      }

      await Promise.allSettled(promises);
    })()
  );
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      const oldOptions =
        event.oldSubscription && event.oldSubscription.options
          ? event.oldSubscription.options
          : { userVisibleOnly: true, applicationServerKey: undefined };
      let subscription = null;
      try {
        subscription = await self.registration.pushManager.subscribe(oldOptions);
      } catch {
        return;
      }

      const json = subscription.toJSON();
      if (!json.keys || !json.keys.p256dh || !json.keys.auth) return;

      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: subscription.endpoint,
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        }),
      }).catch(() => {});
    })()
  );
});
