#!/usr/bin/env node
/**
 * Waterfall profiler: prints, in start order, every resource the page loads
 * with its timing (start, duration, size, initiator) plus the LCP element
 * description. Run against production:
 *
 *   node scripts/perf-waterfall.mjs --url=https://www.getnayi.com/
 */
import { chromium } from "playwright";

const urlArg =
  process.argv.find((a) => a.startsWith("--url="))?.slice("--url=".length) ??
  "https://www.getnayi.com/";

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();

await page.addInitScript(() => {
  window.__perf = { lcp: null, lcpEl: null };
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (e.entryType === "largest-contentful-paint" && !window.__perf.lcp) {
          window.__perf.lcp = e.startTime;
          window.__perf.lcpEl = `${e.element?.tagName ?? "?"} ${e.element?.id ? "#" + e.element.id : ""} ${e.element?.className?.toString?.().slice(0, 60) ?? ""}`;
        }
      }
    }).observe({ type: "largest-contentful-paint", buffered: true });
  } catch {}
});

await page.goto(urlArg, { waitUntil: "load", timeout: 60000 });
await page.waitForTimeout(800);

const water = await page.evaluate(() => {
  const nav = performance.getEntriesByType("navigation")[0];
  const resources = performance.getEntriesByType("resource").map((r) => ({
    name: r.name.length > 120 ? r.name.slice(0, 120) + "…" : r.name,
    start: Math.round(r.startTime),
    dur: Math.round(r.duration),
    size: r.transferSize || 0,
    initiator: r.initiatorType,
  }));
  return {
    nav: {
      ttfb: Math.round(nav.responseStart - nav.requestStart),
      dcl: Math.round(nav.domContentLoadedEventEnd),
      load: Math.round(nav.loadEventEnd),
    },
    lcp: window.__perf.lcp,
    lcpEl: window.__perf.lcpEl,
    resources,
  };
});
await browser.close();

console.log(JSON.stringify(water, null, 2));
