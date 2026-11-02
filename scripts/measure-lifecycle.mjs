#!/usr/bin/env node
/**
 * Cold/warm request lifecycle measurement against a Vercel deployment.
 *
 * WHAT THIS MEASURES, PER REQUEST
 *   tcp / tls      socket connect + TLS handshake
 *   headers        navigation start -> response headers
 *   firstByte      navigation start -> first byte of the BODY
 *   complete       navigation start -> last byte of the body
 *   serverTiming   the Server-Timing response header (edge phases only)
 *   x-gn-rid       our correlation key, echoed on the response and embedded in
 *                  the GN_TIMING log line the render writes when it finishes
 *
 * WHAT IT DELIBERATELY DOES NOT CLAIM
 * It does not label any request "cold". A cold Vercel instance pays platform
 * initialisation (image pull, lambda boot) BEFORE any application code runs,
 * and that window is invisible from inside the function. Ordering carries no
 * information either: the first request this harness sends is not necessarily
 * the first request the instance ever served.
 *
 * Instead every sample carries `waitedMs` (gap since the previous request) and
 * `residualMs`, and classification is left to `classify.mjs` as an explicit,
 * inspectable decision rather than an assumption baked into the collector.
 *
 * Nothing here is sent to production by this script; it only issues GETs.
 * The `x-gn-timing` header is inert unless the deployment also sets
 * SERVER_TIMING_ALLOWED=1.
 *
 * Usage:
 *   node scripts/measure-lifecycle.mjs --url https://x.vercel.app/settings \
 *     --cookie "sb-access-token=...; sb-refresh-token=..." \
 *     --n 30 --gap 9000 --out .tmp/lifecycle.json
 */

import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import https from "node:https";
import http from "node:http";

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? fallback : argv[i + 1];
};

const url = arg("url");
if (!url) {
  console.error("usage: --url <absolute url> [--cookie <cookie>] [--n 30] [--gap 9000] [--out path]");
  process.exit(2);
}
const cookie = arg("cookie", "");
const N = Number(arg("n", "30"));
const GAP = Number(arg("gap", "9000"));
const OUT = resolve(arg("out", ".tmp/lifecycle.json"));
const TIMING_HEADER = arg("timing", "1");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r1 = (v) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 10) / 10 : null);

/**
 * One request, with socket-level breakdown.
 * `waitedMs` is supplied by the caller because it is a property of the SEQUENCE,
 * not of any single request.
 */
function probe(waitedMs, index) {
  const target = new URL(url);
  const mod = target.protocol === "https:" ? https : http;
  const t0 = process.hrtime.bigint();
  const ms = () => Number(process.hrtime.bigint() - t0) / 1e6;

  return new Promise((resolvePromise) => {
    const sample = {
      index,
      waitedMs: r1(waitedMs),
      startedAt: new Date().toISOString(),
      tcpMs: null,
      tlsMs: null,
      headersMs: null,
      firstByteMs: null,
      completeMs: null,
      status: null,
      bytes: 0,
      rid: null,
      vercelId: null,
      serverTiming: null,
      error: null,
    };

    let tlsStart = 0;
    const req = mod.request(
      {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port || (target.protocol === "https:" ? 443 : 80),
        path: target.pathname + target.search,
        method: "GET",
        headers: {
          ...(cookie ? { cookie } : {}),
          "x-gn-timing": TIMING_HEADER,
          accept: "text/html",
          "accept-encoding": "identity",
          // Collapse RSC prefetch traffic so one probe == one document.
          "rsc": "0",
        },
      },
      (res) => {
        sample.headersMs = r1(ms());
        sample.status = res.statusCode ?? null;
        sample.rid = res.headers["x-gn-rid"] ?? null;
        sample.vercelId = res.headers["x-vercel-id"] ?? null;
        sample.serverTiming = res.headers["server-timing"] ?? null;

        res.on("data", (chunk) => {
          if (sample.firstByteMs === null) sample.firstByteMs = r1(ms());
          sample.bytes += chunk.length;
        });
        res.on("end", () => {
          sample.completeMs = r1(ms());
          // Residual = time the client saw that neither the edge header nor the
          // body accounts for. A large residual on an otherwise-normal render is
          // the observable SHADOW of platform initialisation. It is a proxy, and
          // it also absorbs network and queueing, so it bounds rather than
          // identifies the cold portion.
          const known = sample.firstByteMs ?? sample.headersMs ?? 0;
          sample.residualMs = r1(Math.max(0, (sample.completeMs ?? 0) - known));
          resolvePromise(sample);
        });
        res.on("error", (e) => {
          sample.error = String(e?.message ?? e);
          resolvePromise(sample);
        });
      },
    );

    req.on("socket", (socket) => {
      socket.on("lookup", () => { sample.tcpMs = 0; });
      socket.on("connect", () => { sample.tcpMs = r1(ms()); tlsStart = performance.now(); });
      socket.on("secureConnect", () => { sample.tlsMs = r1(performance.now() - tlsStart); });
    });
    req.on("error", (e) => {
      sample.error = String(e?.message ?? e);
      resolvePromise(sample);
    });

    req.end();
  });
}

const samples = [];
let prevEnd = Date.now();
for (let i = 0; i < N; i++) {
  if (i > 0) await sleep(GAP);
  const waited = Date.now() - prevEnd;
  const s = await probe(waited, i);
  prevEnd = Date.now();
  samples.push(s);
  const label = s.status === 200 ? "ok" : `HTTP ${s.status}${s.error ? ` ${s.error}` : ""}`;
  console.error(
    `[${i + 1}/${N}] ${label} fb=${s.firstByteMs}ms complete=${s.completeMs}ms waited=${s.waitedMs}ms`
  );
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(
  OUT,
  JSON.stringify({ url, capturedAt: new Date().toISOString(), samples }, null, 2),
  "utf8"
);
console.error(`\nwrote ${OUT} (${samples.length} samples)`);