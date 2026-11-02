import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Deploy identity for the PWA updater. sw.js bytes only change when someone
 * bumps CACHE_VERSION (last manual bump: 2026-09-03), so app-only deploys
 * never triggered service-worker `updatefound`/`controllerchange` and live
 * tabs stayed on the old bundle indefinitely  -  the "old PWA never updates"
 * bug. AppUpdater polls this on boot, hourly, and when the tab becomes
 * visible: a different build than the stored one queues a reload for the
 * next hidden moment.
 *
 * The value is an OPAQUE digest, not the deployment id or commit sha
 * (SEC-015): `/api/version` is unauthenticated, so handing out the raw
 * VERCEL_DEPLOYMENT_ID / VERCEL_GIT_COMMIT_SHA told an unauthenticated
 * caller which commit and which deployment is live. AppUpdater only ever
 * compares the string for equality, so a digest is a drop-in.
 *
 * "dev" keeps local/dev checks inert (AppUpdater only runs in production).
 */
async function opaqueBuild(raw: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return [...new Uint8Array(digest)]
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function GET() {
  const raw =
    process.env.VERCEL_DEPLOYMENT_ID ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.VERCEL_URL ||
    "dev";
  const build = raw === "dev" ? "dev" : await opaqueBuild(raw);
  return NextResponse.json(
    { build },
    { headers: { "cache-control": "no-store, max-age=0" } }
  );
}