const CACHE_VERSION = "v2";
const SHELL_CACHE = `getnayi-shell-${CACHE_VERSION}`;
const IMAGE_CACHE = `getnayi-image-${CACHE_VERSION}`;
const API_CACHE = `getnayi-api-${CACHE_VERSION}`;

const PRECACHE_URLS = [
  "/offline",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-192-maskable.png",
  "/icon-512-maskable.png",
  "/manifest.json",
  "/widgets/feed-template.json",
  "/widgets/feed-data.json",
];

const ALLOWED_URL_PREFIXES = [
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
  "/offline",
];

function isAllowedUrl(url) {
  try {
    const parsed = new URL(url, self.location.origin);
    if (parsed.origin !== self.location.origin) return false;
    if (parsed.pathname === "/" || parsed.pathname === "/offline") return true;
    return ALLOWED_URL_PREFIXES.some((r) => parsed.pathname.startsWith(r));
  } catch {
    return false;
  }
}

function isMediaRequest(request) {
  const url = request.url;
  return (
    url.includes(".m3u8") ||
    url.includes(".mp4") ||
    url.includes(".ts") ||
    url.includes("mediadelivery.net") ||
    url.includes("b-cdn.net") && (url.includes("/videos/") || url.includes("/playlist"))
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
    url.hostname.includes("supabase.co") && url.pathname.includes("storage")
  );
}

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/_next/image") ||
    url.pathname.match(/\.(?:js|css|woff2?|ttf|otf)$/)
  );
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
          .filter((k) => ![SHELL_CACHE, IMAGE_CACHE, API_CACHE].includes(k))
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

  if (request.mode === "navigate") {
    event.respondWith(networkFirstWithOfflineFallback(event));
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request, SHELL_CACHE));
    return;
  }

  if (isImageRequest(request)) {
    event.respondWith(staleWhileRevalidate(request, IMAGE_CACHE));
    return;
  }

  if (isApiRequest(url)) {
    if (url.pathname.startsWith("/api/push/") || url.pathname.includes("/auth/")) return;
    event.respondWith(networkFirst(request, API_CACHE, 30));
    return;
  }

  event.respondWith(staleWhileRevalidate(request, SHELL_CACHE));
});

async function networkFirstWithOfflineFallback(event) {
  const request = event.request;
  try {
    const response = event.preloadResponse
      ? await event.preloadResponse
      : undefined;
    const netResponse = response || (await fetch(request));
    if (netResponse.ok) {
      const cache = await caches.open(SHELL_CACHE);
      cache.put(request, netResponse.clone());
    }
    return netResponse;
  } catch {
    let cached = await caches.match(request);
    if (!cached) cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const url = new URL(request.url);
    if (url.pathname === "/feed" || url.searchParams.get("source") === "pwa") {
      const feedFallback = (await caches.match("/feed")) || (await caches.match("/feed?source=pwa"));
      if (feedFallback) return feedFallback;
    }
    const offline = await caches.match("/offline");
    if (offline) return offline;
    return new Response("Offline — connect to continue browsing Getnayi.", {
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
    event.waitUntil((async () => {
      const clients = await self.clients.matchAll();
      clients.forEach((c) => c.postMessage({ type: "SYNC" }));
    })());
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
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: notificationId || `getnayi-${type}`,
    renotify: true,
    requireInteraction: false,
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

  const fullUrl = new URL(targetUrl, self.location.origin).href;

  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && "focus" in client) {
            client.focus();
            if ("navigate" in client) return client.navigate(fullUrl);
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
      const sub = await self.registration.pushManager.subscribe(
        event.oldSubscription ? event.oldSubscription.options : event.newSubscription?.options
      );
      const keys = sub.toJSON().keys;
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: sub.endpoint,
          p256dh: keys.p256dh,
          auth: keys.auth,
        }),
      });
    })()
  );
});
