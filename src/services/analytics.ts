// Analytics service - STUB FILE
// This is a placeholder to prevent build errors

export interface AnalyticsEvent {
  name: string;
  properties?: Record<string, unknown>;
  timestamp?: number;
}

export function trackEvent(event: AnalyticsEvent): void {
  // Stub implementation
  if (process.env.NODE_ENV === "development") {
    console.log("[Analytics]", event);
  }
}

export function trackPageView(path: string): void {
  trackEvent({ name: "page_view", properties: { path } });
}

export function trackUserAction(action: string, data?: Record<string, unknown>): void {
  trackEvent({ name: action, properties: data });
}

export function trackFollow(userId: string): void {
  trackEvent({ name: "follow", properties: { userId } });
}

export const analytics = {
  track: trackEvent,
  pageView: trackPageView,
  action: trackUserAction,
  follow: trackFollow,
};
