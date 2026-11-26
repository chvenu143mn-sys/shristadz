const CACHE_VERSION = "v13";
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

// "/" is exact-match only: startsWith("/") would allow every same-origin
// path and defeat the allowlist. All other entries are prefixes.
function isAllowedUrl(url) {
  try {
    const parsed = new URL(url, self.location.origin);
    // Same-host only, but BOTH the apex and www are the same site: both serve
    // the app (verified — no redirect between them), so a push built on
    // https://www.getnayi.com must still be navigable from an apex-registered
    // worker. Comparing full origins rejected that and silently dropped the
    // target route, sending every tap to /activity instead of the video.
    // Compare hostnames with a leading "www." stripped.
    const normalize = (h) => h.toLowerCase().replace(/^www\./, "");
    if (normalize(parsed.hostname) !== normalize(self.location.hostname)) return false;
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    if (!parsed.pathname.startsWith("/")) return false;
    return ALLOWED_ROUTES.some((r) =>
      r === "/" ? parsed.pathname === "/" : parsed.pathname.startsWith(r)
    );
  } catch {
    return false;
  }
}

const ALLOWED_ROUTES = [
  "/",
  "/feed",
  "/discover",
  "/activity",
  "/alerts",
  "/profile",
  "/settings",
  "/security",
  "/legal",
  "/u/",
  "/video/",
  "/product/",
  "/brand/",
  "/creator/",
  "/category/",
  "/h/",
  "/search",
  "/trending",
  "/saved",
  "/pricing",
  "/hashtags",
  "/deals",
  "/offline",
  "/upload",
  "/onboarding",
];

// Never persist responses the server marked uncacheable. The API sends
// `no-store` on personalized endpoints (consent, notifications); the cache
// helpers previously checked only response.ok and could serve stale reads.
function isNoStore(response) {
  const cc = response.headers ? response.headers.get("cache-control") : "";
  return !!cc && cc.toLowerCase().includes("no-store");
}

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
      } catch {
        // One missing precache URL must not block install; runtime caching covers the gap and the next activate retries.
      }
      // NOTE: we deliberately do NOT pre-cache route HTML (e.g. /feed) here.
      // Cached HTML from a previous deploy references dead hashed chunks after
      // the next deploy, which booted users into a broken shell until they
      // hard-refreshed. HTML is always fetched live; only /offline is cached.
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
        } catch {
          // Navigation preload is an optimisation that insecure contexts and older engines refuse — the plain fetch path still works.
        }
      }
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => !CURRENT_CACHES.includes(k))
          .filter((k) => k.startsWith("getnayi-"))
          .map((k) => caches.delete(k))
      );
      // Self-heal: v11 no longer stores route HTML. If an older version somehow
      // wrote HTML entries into the CURRENT shell cache (upgrade edge), delete
      // any cached HTML documents so a future rollback can never serve them.
      try {
        const shell = await caches.open(SHELL_CACHE);
        const reqs = await shell.keys();
        await Promise.all(
          reqs
            .filter((r) => r.mode === "navigate" || (r.destination || "") === "document")
            .map((r) => shell.delete(r))
        );
      } catch {
        // A stale shell entry we cannot delete is retried on the next activate; activation itself must still complete.
      }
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
      event.respondWith(staleWhileRevalidate(request, IMAGE_CACHE, 300));
    }
    return;
  }

  // Auth codes, tokens and attribution ids must never be replayed from a
  // runtime cache. Bypass caching entirely when one appears in the query.
  const SENSITIVE_PARAMS = ["code", "token", "next", "sid"];
  if (SENSITIVE_PARAMS.some((p) => url.searchParams.has(p))) {
    event.respondWith(fetch(request));
    return;
  }

  if (request.mode === "navigate" || request.destination === "document") {
    event.respondWith(navigationHandler(event));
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
    event.respondWith(staleWhileRevalidate(request, IMAGE_CACHE, 300));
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

  // RSC navigation payloads are deploy-specific: replaying a cached one after
  // a deploy renders the old UI against new chunks. Always hit the network.
  const acceptHeader = request.headers.get("accept") || "";
  if (request.headers.has("rsc") || url.searchParams.has("_rsc") || acceptHeader.includes("text/x-component")) {
    event.respondWith(fetch(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request, SHELL_CACHE, 60));
});

/**
 * Navigation strategy — NETWORK-ONLY with an offline fallback:
 * - HTML is NEVER served from cache and NEVER written to cache. Cached HTML
 *   from an old deploy references dead hashed chunks (404 after every deploy)
 *   and previously left users stuck on a broken shell until a hard refresh.
 * - If the network fails, show the cached /offline page (safe, static shell).
 * - A stale-HTML cache self-heal runs on activation for older installs.
 * - NAV TIMEOUT: a cold/stuck serverless function can hold the navigation
 *   fetch open for many seconds while the PWA/TWA shows a blank shell. The
 *   fetch races a hard deadline; losing the race serves the cached /offline
 *   shell so the user is never left staring at a frozen screen. The cache is
 *   not written from this path, so the "never replay stale HTML" rule is
 *   unchanged.
 */
const NAV_FETCH_TIMEOUT_MS = 4000;

async function navigationHandler(event) {
  const request = event.request;
  try {
    const preload = event.preloadResponse ? await event.preloadResponse : undefined;
    let response = preload;
    if (!response) {
      response = await Promise.race([
        fetch(request),
        new Promise((resolve) => {
          setTimeout(() => resolve(null), NAV_FETCH_TIMEOUT_MS);
        }),
      ]);
    }
    if (response) return response;
  } catch {
    // Network failed. Never replay cached route HTML — it may reference
    // chunks that no longer exist on the server. Offline page only.
  }
  try {
    const offline = await caches.match("/offline");
    if (offline) return offline;
  } catch {
    // No offline page is cached yet — fall through to the plain response instead of throwing out of respondWith.
  }
  return new Response("Offline \u2014 connect to continue browsing Getnayi.", {
    status: 503,
    headers: { "Content-Type": "text/html" },
  });
}

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok && !isNoStore(response)) {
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
    if (response.ok && response.status === 200 && !isNoStore(response)) {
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

async function staleWhileRevalidate(request, cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const fetchPromise = fetch(request)
    .then(async (response) => {
      if (response.ok && !isNoStore(response)) {
        await cache.put(request, response.clone());
        // staleWhileRevalidate previously grew without bound (image and shell
        // caches) — trim after every insert so long-lived installs can't hit
        // browser storage eviction pressure.
        if (maxEntries) await trimCache(cacheName, maxEntries);
      }
      return response;
    })
    .catch(() => null);
  return cached || (await fetchPromise) || new Response("", { status: 504 });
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
        } catch {
          // Shown-tracking is an analytics beacon; a dropped event must never affect notification delivery.
        }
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
      // The previous code resubscribed with applicationServerKey: undefined,
      // which fails when the push service requires the VAPID key — silently
      // losing the subscription. Fetch the real key first; fall back to the
      // old options only if the fetch fails.
      let serverKey = null;
      try {
        const keyRes = await fetch("/api/push/vapid-public-key", { cache: "no-store" });
        if (keyRes.ok) {
          const keyJson = await keyRes.json().catch(() => ({}));
          if (typeof keyJson.publicKey === "string" && keyJson.publicKey) {
            const raw = keyJson.publicKey.replace(/-/g, "+").replace(/_/g, "/");
            const bin = atob(raw);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            serverKey = bytes;
          }
        }
      } catch {
        // A bad or unfetchable VAPID key leaves serverKey null, which is exactly what the fallbackOptions branch below handles.
      }
      const fallbackOptions =
        event.oldSubscription && event.oldSubscription.options
          ? event.oldSubscription.options
          : { userVisibleOnly: true };
      const options = serverKey
        ? { userVisibleOnly: true, applicationServerKey: serverKey }
        : fallbackOptions;
      let subscription = null;
      try {
        subscription = await self.registration.pushManager.subscribe(options);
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
