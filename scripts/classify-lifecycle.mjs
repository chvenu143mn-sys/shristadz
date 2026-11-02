#!/usr/bin/env node
/**
 * Join client-side samples with Vercel runtime logs and classify requests.
 *
 * WHY THE JOIN EXISTS
 * Response headers are finalised BEFORE the render finishes, so the
 * Server-Timing header can only ever carry edge phases. The render timeline is
 * written to the platform log (`GN_TIMING …`) at the moment the render ends.
 * The two halves are joined on `rid`: the response echoes `x-gn-rid`, and the
 * log payload embeds the same value.
 *
 * CLASSIFICATION IS A DECISION, NOT AN ASSUMPTION
 * `classify()` picks cold vs warm from the UNEXPLAINED RESIDUAL — the time
 * between the first body byte and the last one, which no edge or render phase
 * accounts for. A large residual means the platform spent time we cannot see
 * (initialisation, queueing, network); a small one means the request was served
 * from a live instance.
 *
 * It deliberately does NOT use "first request the harness sent" — that measures
 * the harness, not the instance.
 *
 * Usage:
 *   node scripts/classify-lifecycle.mjs .tmp/lifecycle.json .tmp/logs.jsonl
 */

import { readFileSync, writeFileSync } from "node:fs";

const [samplePath, logPath] = process.argv.slice(2);
if (!samplePath) {
  console.error("usage: classify-lifecycle.mjs <lifecycle.json> [logs.jsonl]");
  process.exit(2);
}

const data = JSON.parse(readFileSync(samplePath, "utf8"));
const samples = data.samples ?? [];

// --- pull GN_TIMING payloads out of the log export ----------------------------
const renderByRid = new Map();
const logMetaByRid = new Map();
if (logPath) {
  // Strip a UTF-8 BOM before parsing. Windows PowerShell's
  // `Set-Content -Encoding UTF8` writes one, and it lands on the FIRST log line
  // only — so that request's render phase silently disappears from the join and
  // gets reported as "no render log". A silent single-line loss in the exact
  // tool used to decide what is measurable is not acceptable.
  const raw = readFileSync(logPath, "utf8").replace(/^\uFEFF/, "");
  let parseFailures = 0;
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    let rec;
    try { rec = JSON.parse(line); } catch { parseFailures++; continue; }
    // Vercel returns TWO shapes for the same log content:
    //   1. a bare log line  -> { message: "GN_TIMING {…}" }
    //   2. a request summary -> { message: "", logs: [ { message: "…" }, … ] }
    // Shape 2 is what a request that emitted several lines looks like — and it
    // is exactly what every COLD sample returned. Reading only the top-level
    // `message` silently discarded all of them, which made three of four cold
    // requests look unmeasurable when the data was present the whole time.
    const messages = [
      rec.message ?? rec.text ?? rec.msg ?? "",
      ...(Array.isArray(rec.logs) ? rec.logs.map((l) => l?.message ?? "") : []),
    ];
    for (const msg of messages) {
      const at = String(msg).indexOf("GN_TIMING ");
      if (at === -1) continue;
      let payload;
      try { payload = JSON.parse(String(msg).slice(at + "GN_TIMING ".length)); } catch { parseFailures++; continue; }
      renderByRid.set(payload.rid, payload);
      logMetaByRid.set(payload.rid, {
        // The JSON log schema has no `requestId` field; the platform correlates
        // on `traceId`, and the log line itself has an `id`. `rid` remains the
        // join key we actually depend on.
        vercelTraceId: rec.traceId ?? null,
        logId: rec.id ?? null,
        source: rec.source ?? null,
        requestPath: rec.requestPath ?? null,
        responseStatusCode: rec.responseStatusCode ?? null,
        logTimestampMs: rec.timestamp ?? null,
      });
    }
  }
  if (parseFailures) {
    // Never fail quietly: a dropped log line is a request that will be reported
    // as having no render data, which looks like an absence of measurement
    // rather than a defect in the tool doing the measuring.
    console.error(`WARNING: ${parseFailures} log line(s) could not be parsed; those requests cannot be joined.`);
  }
}

/** Parse `name;dur=…;desc="…"` from a Server-Timing header value. */
function parseServerTiming(value) {
  const out = {};
  if (!value) return out;
  for (const part of String(value).split(/,\s*(?=[A-Za-z0-9_-]+;dur=)/)) {
    const m = part.trim().match(/^([A-Za-z0-9_-]+);dur=([\d.]+)/);
    if (m) out[m[1]] = Number(m[2]);
  }
  return out;
}

const r1 = (v) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 10) / 10 : null);

const quantiles = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.max(0, Math.ceil((p * s.length) - 1)))];
  const median = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  return {
    n: s.length,
    min: r1(s[0]),
    median: r1(median),
    p95: r1(q(0.95)),
    max: r1(s[s.length - 1]),
    mean: r1(s.reduce((a, b) => a + b, 0) / s.length),
  };
};

// Residual = end-to-end minus the body time the server itself accounted for.
//
// A COLD instance shows up here as a large residual, but a residual is NOT a
// clean cold signal: it also absorbs connection setup, the edge->origin leg,
// queueing and response streaming. Measured from a workstation against a Mumbai
// region that baseline is ~400 ms, large enough to swamp a modest cold start.
// So the threshold is derived from the run's OWN best-case residual rather than
// hard-coded: whatever the fastest request had to spend on non-server work is,
// by definition, this run's floor.
const COLD_MARGIN_MS = 400; // added on top of the observed floor
// A process that answers a request less than this many ms after its modules were
// evaluated was, for our purposes, freshly booted. Requests answered by a longer-
// lived process cannot be called cold no matter how large their residual is.
const COLD_PROCESS_AGE_MS = 5000;

// Instance continuity: if processAgeMs only ever increases, one process served
// the whole run and nothing in it was cold. That is evidence about instance
// identity which the "first timed request" flag cannot provide.
function analyseContinuity(samples) {
  const ages = samples.map((s) => s.processAgeMs).filter((v) => v != null);
  if (ages.length < 3) return { comparable: ages.length, monotonic: null, note: "too few matched render logs" };
  const deltas = ages.slice(1).map((a, i) => a - ages[i]);
  const nonNegative = deltas.filter((d) => d >= 0).length;
  return {
    comparable: ages.length,
    monotonic: nonNegative === deltas.length,
    ageSpanMs: r1(ages[ages.length - 1] - ages[0]),
    note:
      nonNegative === deltas.length
        ? "processAgeMs only increases: one process served this whole span"
        : "processAgeMs resets mid-series: more than one distinct process served it",
  };
}

function classify(s, floor) {
  const render = s.rid ? renderByRid.get(s.rid) : null;
  const edge = parseServerTiming(s.serverTiming);
  const edgeTotal = edge.edge_total ?? null;
  const renderTotal = render?.totalMs ?? null;
  // Body time the server accounts for; everything else is residual.
  const explained = (edgeTotal ?? 0) + (renderTotal ?? 0);
  const residual = r1(Math.max(0, (s.completeMs ?? 0) - explained));
  const residualToFirstByte = r1(Math.max(0, (s.firstByteMs ?? 0) - (edgeTotal ?? 0)));
  return {
    ...s,
    edgePhases: edge,
    renderPhases: render?.phases ?? null,
    renderTotalMs: renderTotal,
    edgeTotalMs: edgeTotal,
    explainedMs: r1(explained),
    unexplainedMs: residual,
    unexplainedToFirstByteMs: residualToFirstByte,
    firstTimedRequestInProcess: render?.firstTimedRequestInProcess ?? null,
    processAgeMs: render?.processAgeMs ?? null,
    vercelTraceId: s.rid ? (logMetaByRid.get(s.rid)?.vercelTraceId ?? null) : null,
    logTimestampMs: s.rid ? (logMetaByRid.get(s.rid)?.logTimestampMs ?? null) : null,
    // A sample with NO render log cannot be classified at all. Log ingestion lags
    // the request, so `explained` would collapse to the edge total alone and the
    // residual would jump by the entire render duration — an artefact that looks
    // exactly like a cold start. Calling that "cold" would be measuring my own
    // log delay, so it is reported separately instead.
    //
    // CLASSIFICATION IS ANCHORED ON processAgeMs, NOT ON THE RESIDUAL.
    //
    // The residual is a poor discriminator on its own, and the captured data
    // shows why. One sample ran on an instance 365 s old and took 1467 ms, all
    // of it inside `get_my_flow_state` (378 ms -> 1098 ms) — a slow database
    // round-trip on a warm instance. Its residual is large, and a
    // residual-only rule would have called it a cold start.
    //
    // processAgeMs is milliseconds since the module was evaluated in the
    // process that served the request. A genuinely cold instance answers its
    // first request with a small value; an instance that has been alive answers
    // with a large one. That distinguishes "the platform just booted this" from
    // "something was slow", which is exactly the distinction that matters here.
    //
    // It still bounds rather than proves: platform init that completes before
    // our code loads is included in NO field. See `unmeasurable` below.
    classification: !render
      ? "unclassified-no-render-log"
      : render.processAgeMs != null && render.processAgeMs <= COLD_PROCESS_AGE_MS
        ? "cold-consistent"
        : residual > (floor ?? 0) + COLD_MARGIN_MS
          ? "warm-instance-slow"
          : "warm-consistent",
  };
}

// The floor is the p10 of the residual, computed ONLY over samples that have a
// render log — including samples without one would pull the floor up for the
// wrong reason and shrink the measured spread.
const residualValues = samples
  .map((s) => {
    const edge = parseServerTiming(s.serverTiming);
    const render = s.rid ? renderByRid.get(s.rid) : null;
    if (!render) return null;
    const explained = (edge.edge_total ?? 0) + (render.totalMs ?? 0);
    return r1(Math.max(0, (s.completeMs ?? 0) - explained));
  })
  .filter((v) => v != null && Number.isFinite(v))
  .sort((a, b) => a - b);
const floor = residualValues.length ? r1(residualValues[Math.floor(residualValues.length * 0.1)]) : null;

const joined = samples.map((s) => classify(s, floor));
const out = {
  url: data.url,
  capturedAt: data.capturedAt,
  method: {
    classificationRule:
      `processAgeMs <= ${COLD_PROCESS_AGE_MS} -> cold-consistent; ` +
      `otherwise unexplained > floor(${floor}ms) + ${COLD_MARGIN_MS}ms -> warm-instance-slow; else warm-consistent`,
    primaryDiscriminator: "processAgeMs (instance freshness as the process itself sees it)",
    whyNotResidualAlone:
      "A warm instance with a slow database round-trip produces the same large residual as a cold one. One captured sample ran on a 365 s-old instance and took 1467 ms entirely inside get_my_flow_state.",
    floorBasis: "p10 of this run's own unexplained residual",
    explicitlyNotUsed: ["order of requests in the harness", "firstTimedRequestInProcess"],
    caveat:
      "The residual also absorbs connection setup, the edge->origin leg, queueing and body streaming. It BOUNDS the cold portion; it does not isolate it.",
    unmeasurable: [
      "platform function initialisation (image pull / lambda boot) — completes before any application code runs",
      "edge PoP -> region network path beyond the TCP/TLS handshake",
      "whether a warm instance was idle vs actively serving",
    ],
  },
  stats: {
    firstByteMs: quantiles(joined.map((s) => s.firstByteMs).filter((v) => v != null)),
    completeMs: quantiles(joined.map((s) => s.completeMs).filter((v) => v != null)),
    tcpMs: quantiles(joined.map((s) => s.tcpMs).filter((v) => v != null)),
    tlsMs: quantiles(joined.map((s) => s.tlsMs).filter((v) => v != null)),
    edgeTotalMs: quantiles(joined.map((s) => s.edgeTotalMs).filter((v) => v != null)),
    renderTotalMs: quantiles(joined.map((s) => s.renderTotalMs).filter((v) => v != null)),
    unexplainedMs: quantiles(joined.map((s) => (s.renderPhases ? s.unexplainedMs : null))),
    instanceContinuity: analyseContinuity(joined),
    coldConsistent: joined.filter((s) => s.classification === "cold-consistent").length,
    warmInstanceSlow: joined.filter((s) => s.classification === "warm-instance-slow").length,
    warmConsistent: joined.filter((s) => s.classification === "warm-consistent").length,
    unclassifiedNoRenderLog: joined.filter((s) => s.classification === "unclassified-no-render-log").length,
    renderLogsMatched: joined.filter((s) => s.renderPhases).length,
    samplesWithRenderLog: joined.filter((s) => s.renderPhases).length,
  },
  samples: joined,
};

const dest = samplePath.replace(/\.json$/, "-joined.json");
writeFileSync(dest, JSON.stringify(out, null, 2), "utf8");
console.error(`wrote ${dest}`);
console.error(JSON.stringify(out.stats, null, 2));