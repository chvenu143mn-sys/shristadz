#!/usr/bin/env node
/**
 * Perf audit for cold/warm page loads (Phase D).
 *
 * Uses the repo's Playwright Chromium with a FRESH browser profile per run, so
 * the first navigation is a true cold load (empty HTTP cache, cold-ish
 * serverless depending on platform state). Collects TTFB, DCL, load, LCP
 * (via a PerformanceObserver installed before page scripts) and resource
 * counts. Prints JSON and optionally fails (exit 1) when thresholds are
 * exceeded — wired to the PERF_* env knobs for CI use.
 *
 * Usage:
 *   node scripts/perf-audit.mjs --url=https://www.getnayi.com
 *   PERF_LCP_MS=2500 PERF_TTFB_MS=2000 node scripts/perf-audit.mjs --url=... --fail
 */
import { chromium } from "playwright";

const args = process.argv.slice(2);
const urlArg = args.find((a) => a.startsWith("--url="))?.slice("--url=".length) ?? "https://www.getnayi.com";
const failHard = args.includes("--fail");

const THRESHOLDS = {
  lcpMs: Number(process.env.PERF_LCP_MS ?? 2500),
  ttfbMs: Number(process.env.PERF_TTFB_MS ?? 1500),
  loadMs: Number(process.env.PERF_LOAD_MS ?? 4000),
};

async function measure(browser, url) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.__perf = { lcp: null };
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (e.entryType === "largest-contentful-paint" && !window.__perf.lcp) {
            window.__perf.lcp = e.startTime;
          }
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
    } catch {
      // older engines
    }
  });
  const t0 = Date.now();
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await page.waitForTimeout(1500);
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType("navigation")[0];
    const res = performance.getEntriesByType("resource");
    return {
      ttfb: n ? n.responseStart - n.requestStart + (n.domainLookupStart > 0 ? n.domainLookupStart : 0) : null,
      dcl: n ? n.domContentLoadedEventEnd : null,
      load: n ? n.loadEventEnd : null,
      requests: res.length,
      transferKB: Math.round(res.reduce((s, r) => s + (r.transferSize || 0), 0) / 1024),
      lcp: window.__perf.lcp,
    };
  });
  const elapsed = Date.now() - t0;
  await context.close();
  return { ...nav, wallMs: elapsed };
}

const browser = await chromium.launch();
const cold = await measure(browser, urlArg);
const warm = await measure(browser, urlArg);
await browser.close();

const report = {
  url: urlArg,
  cold,
  warm,
  thresholds: THRESHOLDS,
  pass: {
    lcp: cold.lcp !== null && cold.lcp <= THRESHOLDS.lcpMs,
    ttfb: cold.ttfb !== null && cold.ttfb <= THRESHOLDS.ttfbMs,
    load: cold.load !== null && cold.load <= THRESHOLDS.loadMs,
  },
};

console.log(JSON.stringify(report, null, 2));

const failed = !Object.values(report.pass).every(Boolean);
if (failed && failHard) {
  console.error("PERF AUDIT FAILED — thresholds exceeded (see report.pass)");
  process.exit(1);
}
process.exit(0);
