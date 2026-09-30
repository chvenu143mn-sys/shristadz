import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Deploy identity for the PWA updater. sw.js bytes only change when someone
 * bumps CACHE_VERSION (last manual bump: 2026-09-03), so app-only deploys
 * never triggered service-worker `updatefound`/`controllerchange` and live
 * tabs stayed on the old bundle indefinitely — the "old PWA never updates"
 * bug. AppUpdater polls this on boot, hourly, and when the tab becomes
 * visible: a different build than the stored one queues a reload for the
 * next hidden moment.
 *
 * Vercel exposes at least one deployment-scoped variable at runtime; "dev"
 * keeps local/dev checks inert (AppUpdater only runs in production anyway).
 */
export function GET() {
  const build =
    process.env.VERCEL_DEPLOYMENT_ID ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.VERCEL_URL ||
    "dev";
  return NextResponse.json(
    { build },
    { headers: { "cache-control": "no-store, max-age=0" } }
  );
}
