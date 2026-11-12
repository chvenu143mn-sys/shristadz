// Analytics service  -  consent-gated PostHog + Microsoft Clarity integration, lazy-loaded.
// Neither SDK is loaded until ANALYTICS is granted: no cookies, no requests,
// no globals before an explicit "Accept all" (any undecided/declined browser
// never touches posthog-js or clarity.ms). OPTIONAL_TRACKING additionally unlocks masked
// session recording. A decline after init calls opt_out_capturing()  -  the SDK's
// own consent flag flips immediately, in-session, without a reload  -  and Clarity
// is flipped to no-consent mode via `consentv2` (no cookies, per-page id).
import { getConsentState, type ConsentState } from "@/lib/consent-client";

type PosthogInstance = typeof import("posthog-js").default;

type ClarityConsentState = { ad_Storage: "granted" | "denied"; analytics_Storage: "granted" | "denied" };

// ad_Storage stays DENIED even on an analytics grant: Getnayi runs no
// advertising, and granting it is what makes Clarity set Microsoft's ad
// measurement cookies (_uetvid/_uetmsclkid + a bing.com sync pixel). Our
// privacy policy and Cookie & Tracking Policy both promise no advertising
// cookies  -  this flag is what keeps that true. Heatmaps/replay are
// analytics_Storage, so nothing we actually need is lost.
export const CLARITY_GRANTED: ClarityConsentState = { ad_Storage: "denied", analytics_Storage: "granted" };
export const CLARITY_DENIED: ClarityConsentState = { ad_Storage: "denied", analytics_Storage: "denied" };

// The official Clarity snippet stub: queue calls made before the tag loads,
// then hand the queue to the real script when it takes over `window.clarity`.
interface ClarityGlobal {
  (...args: unknown[]): void;
  q?: unknown[][];
}

declare global {
  interface Window {
    clarity?: ClarityGlobal;
  }
}

let clarityInjected = false;

function startClarity(): boolean {
  if (typeof window === "undefined" || !process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID) return false;
  if (!clarityInjected) {
    if (!window.clarity) {
      const queue: unknown[][] = [];
      const stub: ClarityGlobal = (...args: unknown[]) => {
        queue.push(args);
      };
      stub.q = queue;
      window.clarity = stub;
    }
    const tag = document.createElement("script");
    tag.async = true;
    tag.src = `https://www.clarity.ms/tag/${process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID}`;
    document.head.appendChild(tag);
    clarityInjected = true;
  }
  return true;
}

// Never injects: only re-flags an already-loaded tag as no-consent.
function stopClarity(): void {
  if (!clarityInjected) return;
  window.clarity?.("consentv2", CLARITY_DENIED);
}

function identifyClarity(userId: string): void {
  // Hashed client-side by Clarity; still consent-gated like the PostHog identify.
  if (!analyticsGranted() || !startClarity()) return;
  window.clarity?.("identify", userId);
}

export interface AnalyticsEvent {
  name: string;
  properties?: Record<string, unknown>;
  timestamp?: number;
}

// PostHog privacy invariants — the exact values used at init. Exported so
// regression tests can assert they never regress.
export const POSTHOG_INIT_PRIVACY = {
  autocapture: false,
  capture_pageview: false,
  capture_pageleave: false,
  disable_session_recording: true,
  mask_all_text: true,
  mask_all_element_attributes: true,
} as const;

// Session replay must require BOTH purposes independently: analytics alone
// never enables it.
export function shouldEnableReplay(analytics: ConsentState, replay: ConsentState): boolean {
  return analytics === "granted" && replay === "granted";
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
          ...POSTHOG_INIT_PRIVACY,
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
  if (typeof window === "undefined") return;
  const analytics = getConsentState("ANALYTICS");
  const replay = getConsentState("OPTIONAL_TRACKING");

  if (analytics === "unknown") return;
  if (analytics === "declined") {
    stopClarity(); // Loaded earlier, consent withdrawn in-session → no-consent mode.
    if (!process.env.NEXT_PUBLIC_POSTHOG_KEY || !client) return; // Never loaded  -  nothing to stop.
    client.opt_out_capturing();
    client.set_config({ disable_session_recording: true });
    return;
  }

  if (startClarity()) window.clarity?.("consentv2", CLARITY_GRANTED);

  if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) return;
  const ph = await loadPostHog();
  if (!ph) return;
  ph.opt_in_capturing();
  if (shouldEnableReplay(analytics, replay)) ph.startSessionRecording();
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
  identifyClarity(userId);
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
