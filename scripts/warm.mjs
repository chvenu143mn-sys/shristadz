#!/usr/bin/env node
/**
 * Post-deploy warmer: hits the coldest public routes so real users don't pay
 * the first cold lambda boot after a deploy. Requires network; safe to re-run.
 *
 * Usage: node scripts/warm.mjs [--url https://www.getnayi.com]
 */
const base = process.argv.find((a) => a.startsWith("--url="))?.slice(6) ?? "https://www.getnayi.com";

const paths = ["/", "/feed", "/api/feed?limit=2&viewerRequired=1", "/api/me"];

for (const p of paths) {
  const t0 = Date.now();
  try {
    const res = await fetch(base + p, { redirect: "follow", signal: AbortSignal.timeout(30_000) });
    console.log(`warm ${p} -> ${res.status} in ${Date.now() - t0}ms`);
  } catch (err) {
    console.log(`warm ${p} -> FAIL ${err instanceof Error ? err.message : String(err)}`);
  }
}
