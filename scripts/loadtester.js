#!/usr/bin/env node
/**
 * Zero-dependency load tester.
 * Usage: node scripts/loadtester.js [url] [concurrency] [duration_seconds]
 * Defaults: http://localhost:3000/api/health 10 5
 */
const http = require("node:http");
const url = require("node:url");

const target = process.argv[2] ?? "http://localhost:3000/api/health";
const concurrency = Math.max(1, Number(process.argv[3] ?? 10));
const durationSeconds = Math.max(1, Number(process.argv[4] ?? 5));

const parsed = new URL(target);
const REQUEST_TIMEOUT_MS = 5000;

let keepRunning = true;
let startTime = 0;
const latencies = [];
const statusCounts = new Map();
const errorBuckets = new Map();
let total = 0;
let failures = 0;

function request() {
  return new Promise((resolve) => {
    const started = Date.now();
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: `${parsed.pathname}${parsed.search}`,
        method: "GET",
        headers: { "User-Agent": "GetnayiLoadTester/1.0.0", Connection: "keep-alive" },
      },
      (res) => {
        res.resume();
        res.on("end", () => {
          const elapsed = Date.now() - started;
          latencies.push(elapsed);
          statusCounts.set(res.statusCode, (statusCounts.get(res.statusCode) ?? 0) + 1);
          if (res.statusCode < 200 || res.statusCode > 399) failures += 1;
          resolve();
        });
      }
    );
    req.setTimeout(REQUEST_TIMEOUT_MS, () => {
      req.destroy();
      failures += 1;
      errorBuckets.set("TIMEOUT", (errorBuckets.get("TIMEOUT") ?? 0) + 1);
      resolve();
    });
    req.on("error", (err) => {
      const key = err.code ?? err.message;
      errorBuckets.set(key, (errorBuckets.get(key) ?? 0) + 1);
      failures += 1;
      resolve();
    });
    req.end();
  });
}

async function runWorker() {
  while (keepRunning) {
    await request();
    total += 1;
  }
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}

function fmt(n) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

(async () => {
  console.log(`\n  Getnayi load test: ${target}`);
  console.log(`  concurrency=${concurrency} duration=${durationSeconds}s timeout=${REQUEST_TIMEOUT_MS}ms\n`);

  startTime = Date.now();
  const workers = Array.from({ length: concurrency }, () => runWorker());

  const progress = setInterval(() => {
    const elapsed = (Date.now() - startTime) / 1000;
    const pct = Math.min(100, Math.round((elapsed / durationSeconds) * 100));
    process.stdout.write(`\r  progress: ${pct}% (${total} requests)`);
  }, 100);

  await new Promise((r) => setTimeout(r, durationSeconds * 1000));
  keepRunning = false;
  clearInterval(progress);
  await Promise.all(workers);

  const elapsed = (Date.now() - startTime) / 1000;
  const sorted = [...latencies].sort((a, b) => a - b);
  const rps = total / elapsed;
  const avg = latencies.length ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0;

  console.log("\n\n  results");
  console.log("  -------");
  console.log(`  total requests : ${total}`);
  console.log(`  rps            : ${rps.toFixed(1)}`);
  console.log(`  success rate   : ${((1 - failures / Math.max(1, total)) * 100).toFixed(1)}%`);
  console.log(`  latency min    : ${fmt(sorted[0] ?? 0)}ms`);
  console.log(`  latency avg    : ${fmt(avg)}ms`);
  console.log(`  latency max    : ${fmt(sorted[sorted.length - 1] ?? 0)}ms`);
  console.log(`  latency p50    : ${fmt(percentile(sorted, 0.5))}ms`);
  console.log(`  latency p90    : ${fmt(percentile(sorted, 0.9))}ms`);
  console.log(`  latency p95    : ${fmt(percentile(sorted, 0.95))}ms`);
  console.log(`  latency p99    : ${fmt(percentile(sorted, 0.99))}ms`);

  const codes = [...statusCounts.entries()].sort((a, b) => b[1] - a[1]);
  if (codes.length) {
    console.log("\n  status codes");
    for (const [code, count] of codes) {
      console.log(`    ${code}: ${count} (${((count / total) * 100).toFixed(1)}%)`);
    }
  }
  if (errorBuckets.size) {
    console.log("\n  errors");
    for (const [key, count] of errorBuckets) console.log(`    ${key}: ${count}`);
  }

  const verdict = failures === 0 ? "PASS" : "WARN";
  console.log(`\n  verdict: ${verdict}${failures ? ` (${failures} failures)` : ""}\n`);
  process.exit(failures === 0 ? 0 : 1);
})();
