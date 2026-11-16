"use client";

import dynamic from "next/dynamic";

/**
 * Below-fold PWA utilities, deferred off the hydration critical path.
 *
 * `next/dynamic` with `ssr: false` is only allowed inside a Client Component.
 * The root layout is a Server Component, so these lazy loads live HERE and the
 * layout renders this single client wrapper. SplashScreen stays eager in the
 * layout — it gates first paint and must run immediately.
 */
const AppUpdater = dynamic(() => import("@/components/pwa/AppUpdater").then((m) => m.AppUpdater), {
  ssr: false,
  loading: () => null,
});
const PwaPrompts = dynamic(() => import("@/components/pwa/PwaPrompts").then((m) => m.PwaPrompts), {
  ssr: false,
  loading: () => null,
});
const OfflineIndicator = dynamic(() => import("@/components/pwa/OfflineIndicator").then((m) => m.OfflineIndicator), {
  ssr: false,
  loading: () => null,
});
const PwaSelfHeal = dynamic(() => import("@/components/pwa/PwaSelfHeal").then((m) => m.PwaSelfHeal), {
  ssr: false,
  loading: () => null,
});
const PullToRefresh = dynamic(() => import("@/components/pwa/PullToRefresh").then((m) => m.PullToRefresh), {
  ssr: false,
  loading: () => null,
});
const StuckUserDetector = dynamic(() => import("@/components/pwa/StuckUserDetector").then((m) => m.StuckUserDetector), {
  ssr: false,
  loading: () => null,
});

export function PwaDeferred() {
  return (
    <>
      <AppUpdater />
      <PwaPrompts />
      <OfflineIndicator />
      <PwaSelfHeal />
      <PullToRefresh />
      <StuckUserDetector />
    </>
  );
}
