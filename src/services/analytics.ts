// Analytics service — PostHog integration, lazy-loaded.
// The SDK is dynamically imported so it lands in its own chunk instead of the
// app shell, and everything no-ops cleanly until NEXT_PUBLIC_POSTHOG_KEY exists.
type PosthogInstance = typeof import("posthog-js").default;

export interface AnalyticsEvent {
  name: string;
  properties?: Record<string, unknown>;
  timestamp?: number;
}

let client: PosthogInstance | null = null;
let loading: Promise<PosthogInstance | null> | null = null;

function getPostHog(): Promise<PosthogInstance | null> {
  if (client) return Promise.resolve(client);
  if (typeof window === "undefined" || !process.env.NEXT_PUBLIC_POSTHOG_KEY) {
    return Promise.resolve(null);
  }
  if (!loading) {
    loading = import("posthog-js")
      .then((mod) => {
        mod.default.init(process.env.NEXT_PUBLIC_POSTHOG_KEY!, {
          api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.posthog.com",
          autocapture: false, // We control what we track
          capture_pageview: false,
          capture_pageleave: false,
        });
        client = mod.default;
        return client;
      })
      .catch(() => null);
  }
  return loading;
}

export function trackEvent(event: AnalyticsEvent): void {
  void getPostHog().then((ph) => {
    if (ph) ph.capture(event.name, event.properties);
  });
  if (process.env.NODE_ENV === "development") {
    console.log("[Analytics]", event);
  }
}

export function identifyUser(userId: string, properties?: Record<string, unknown>): void {
  void getPostHog().then((ph) => {
    if (ph && userId) ph.identify(userId, properties);
  });
}

export function trackPageView(path: string): void {
  trackEvent({ name: "$pageview", properties: { path } });
}

export function trackUserAction(action: string, data?: Record<string, unknown>): void {
  trackEvent({ name: action, properties: data });
}

export function trackFollow(userId: string): void {
  trackEvent({ name: "follow", properties: { userId } });
}

export function trackStuckUser(reason: string, path: string): void {
  trackEvent({
    name: "user_stuck",
    properties: { reason, path },
  });
}

export const analytics = {
  track: trackEvent,
  pageView: trackPageView,
  action: trackUserAction,
  follow: trackFollow,
  identify: identifyUser,
  stuck: trackStuckUser,
};
