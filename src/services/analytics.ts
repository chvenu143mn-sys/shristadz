// Analytics service — consent-gated PostHog integration, lazy-loaded.
// The SDK is NOT loaded until ANALYTICS is granted: no cookies, no requests,
// no globals before an explicit "Accept all" (any undecided/declined browser
// never touches posthog-js). OPTIONAL_TRACKING additionally unlocks masked
// session recording. A decline after init calls opt_out_capturing() — the SDK's
// own consent flag flips immediately, in-session, without a reload.
import { getConsentState } from "@/lib/consent-client";

type PosthogInstance = typeof import("posthog-js").default;

export interface AnalyticsEvent {
  name: string;
  properties?: Record<string, unknown>;
  timestamp?: number;
}

let client: PosthogInstance | null = null;
let loading: Promise<PosthogInstance | null> | null = null;

function loadPostHog(): Promise<PosthogInstance | null> {
  if (client) return Promise.resolve(client);
  if (typeof window === "undefined" || !process.env.NEXT_PUBLIC_POSTHOG_KEY) {
    return Promise.resolve(null);
  }
  if (!loading) {
    loading = import("posthog-js")
      .then((mod) => {
        mod.default.init(process.env.NEXT_PUBLIC_POSTHOG_KEY!, {
          api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
          autocapture: false, // We control what we track
          capture_pageview: false,
          capture_pageleave: false,
          // Recording stays off until OPTIONAL_TRACKING is granted; masking is
          // explicit so inputs/text never hit PostHog unmasked.
          disable_session_recording: true,
          mask_all_text: true,
          mask_all_element_attributes: true,
        });
        client = mod.default;
        return client;
      })
      .catch(() => null);
  }
  return loading;
}

function analyticsGranted(): boolean {
  return typeof window !== "undefined" && getConsentState("ANALYTICS") === "granted";
}

// Reacts to any consent change (banner, settings, cross-tab, server merge).
// Undecided = SDK stays unloaded; granted = load + opt in; declined = opt out.
export async function applyAnalyticsConsent(): Promise<void> {
  if (typeof window === "undefined" || !process.env.NEXT_PUBLIC_POSTHOG_KEY) return;
  const analytics = getConsentState("ANALYTICS");
  const replay = getConsentState("OPTIONAL_TRACKING");

  if (analytics === "unknown") return;
  if (analytics === "declined") {
    if (!client) return; // Never loaded — nothing to stop.
    client.opt_out_capturing();
    client.set_config({ disable_session_recording: true });
    return;
  }

  const ph = await loadPostHog();
  if (!ph) return;
  ph.opt_in_capturing();
  if (replay === "granted") ph.startSessionRecording();
  else ph.set_config({ disable_session_recording: true });
}

export function trackEvent(event: AnalyticsEvent): void {
  if (!analyticsGranted()) return;
  void loadPostHog().then((ph) => {
    if (ph) ph.capture(event.name, event.properties);
  });
  if (process.env.NODE_ENV === "development") {
    console.log("[Analytics]", event);
  }
}

export function identifyUser(userId: string, properties?: Record<string, unknown>): void {
  if (!analyticsGranted() || !userId) return;
  void loadPostHog().then((ph) => {
    if (ph) ph.identify(userId, properties);
  });
}

// Call ONLY on logout: clears identity/session. reset() also wipes PostHog's
// own consent flag, so an in-place grant is re-asserted afterwards.
export function resetAnalytics(): void {
  if (!client) return;
  client.reset();
  if (analyticsGranted()) client.opt_in_capturing();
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

// One-shot funnel step: fires on the first credited watch heartbeat, but only
// once consent is granted (an ungranted call does not consume the flag).
let firstWatchDone = false;
export function trackFirstWatch(videoId: string): void {
  if (firstWatchDone || !analyticsGranted()) return;
  firstWatchDone = true;
  trackEvent({ name: "first_watch", properties: { videoId } });
}

export function trackDealTap(dealId: string, source: "deals_page" | "discover_entry"): void {
  trackEvent({ name: "deal_tap", properties: { dealId, source } });
}

export const analytics = {
  track: trackEvent,
  pageView: trackPageView,
  action: trackUserAction,
  follow: trackFollow,
  identify: identifyUser,
  stuck: trackStuckUser,
  firstWatch: trackFirstWatch,
  dealTap: trackDealTap,
  applyConsent: applyAnalyticsConsent,
  reset: resetAnalytics,
};
