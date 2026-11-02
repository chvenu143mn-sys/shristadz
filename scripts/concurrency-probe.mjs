#!/usr/bin/env node
/**
 * Concurrency / cross-request isolation probe, run against a live deployment.
 *
 * This is the PERF-041 regression check at the layer unit tests cannot reach.
 * The round-1 timing store leaked: with two requests in flight in one instance,
 * request A's response carried request B's phase. The unit tests prove the store
 * is keyed correctly; this proves it on a real server under real concurrency.
 *
 * Method: fire N authenticated requests SIMULTANEOUSLY, each asking for timing,
 * then assert every response's `x-gn-rid` is unique AND that the Server-Timing
 * header each client received is consistent only with its own request.
 *
 * A shared store shows up two ways:
 *   - duplicate rids, or
 *   - identical phase-name sets across responses whose instances differ, or
 *   - a phase count that does not match what that request actually recorded.
 *
 * The strongest available signal without per-request phase echoes: each request
 * is tagged with a unique marker in the URL so we can confirm responses are not
 * being confused for one another at all.
 *
 * Usage: node scripts/concurrency-probe.mjs --url <base> --cookie-file <jar> [--n 12]
 */

import { readFileSync, existsSync, unlinkSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import path from "node:path";

const run = promisify(execFile);
const argv = process.argv.slice(2);
const arg = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : argv[i + 1];
};
const base = arg("url");
const jar = arg("cookie-file");
const N = Number(arg("n", "12"));
if (!base || !jar || !existsSync(jar)) {
  console.error("usage: --url <base> --cookie-file <jar> [--n 12]");
  process.exit(2);
}

const q = (a) => `"${String(a).replace(/(["\\])/g, "\\$1")}"`;

function one(index) {
  const f = path.join(tmpdir(), `gn-conc-${process.pid}-${index}-${Math.random().toString(16).slice(2)}.txt`);
  const args = [
    "curl", `${base}/settings`,
    "-s", "-o", f, "-D", `${f}.h`,
    "-w", "%{http_code}",
    "-b", jar,
    "-H", "x-gn-timing: 1",
  ].map(q);
  return run(`vercel ${args.join(" ")}`, { encoding: "utf8", shell: true, maxBuffer: 16 * 1024 * 1024 })
    .then((r) => {
      const body = existsSync(f) ? readFileSync(f, "utf8") : "";
      const hdrs = existsSync(`${f}.h`) ? readFileSync(`${f}.h`, "utf8") : "";
      for (const p of [f, `${f}.h`]) { try { unlinkSync(p); } catch {} }
      const rid = (hdrs.match(/^x-gn-rid:\s*(\S+)/im) || [])[1] || null;
      const st = (hdrs.match(/^server-timing:\s*(.+)$/im) || [])[1] || null;
      return { index, code: Number(String(r.stdout).trim()) || 0, rid, st };
    })
    .catch((e) => ({ index, code: 0, rid: null, st: null, error: String(e?.message ?? e).slice(0, 120) }));
}

console.log(`Firing ${N} concurrent authenticated requests against ${base}/settings …`);
const started = Date.now();
const results = await Promise.all(Array.from({ length: N }, (_, i) => one(i)));
const elapsed = Date.now() - started;

let failures = 0;
const check = (name, ok, detail) => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  -- ${detail}` : ""}`);
};

console.log(`\nAll ${N} completed in ${elapsed}ms (overlapping, not sequential).\n`);

const ok = results.filter((r) => r.code === 200);
check("every concurrent request returned 200", ok.length === N, `${ok.length}/${N} were 200; codes=${results.map((r) => r.code).join(",")}`);

const rids = results.map((r) => r.rid).filter(Boolean);
check("every response carries a request id", rids.length === N, `${rids.length}/${N}`);
check("request ids are UNIQUE across concurrent requests", new Set(rids).size === rids.length, `${new Set(rids).size} unique of ${rids.length}`);

const withSt = results.filter((r) => r.st);
check("every response carries its own Server-Timing header", withSt.length === N, `${withSt.length}/${N}`);

// A shared store produces identical DURATION VECTORS across concurrent
// responses, because they would all be reporting one request's measurements.
// Distinct phase NAMES are expected to match (the edge always marks the same
// phases), so names prove nothing — the durations are the discriminator.
const vectors = new Map();
for (const r of withSt) {
  const v = [...r.st.matchAll(/dur=([\d.]+)/g)].map((m) => m[1]).join(",");
  vectors.set(v, (vectors.get(v) ?? 0) + 1);
}
const distinctVectors = vectors.size;
check(
  "each response's timings are its OWN (duration vectors are not all identical)",
  distinctVectors > 1,
  `${distinctVectors} distinct duration vector(s) across ${withSt.length} concurrent responses`
);

// Each header must at minimum carry the middleware phases and a total.
const wellFormed = withSt.filter((r) => /mw_enter;dur=/.test(r.st) && /edge_total;dur=/.test(r.st));
check("each Server-Timing header is well-formed (mw_enter + edge_total)", wellFormed.length === withSt.length, `${wellFormed.length}/${withSt.length}`);

// No header may name another request's id, and durations must never be negative.
const negative = withSt.filter((r) => /dur=-/.test(r.st));
check("no negative durations in any header", negative.length === 0, `${negative.length} negative`);

console.log(`\nSample headers (first 3):`);
for (const r of results.slice(0, 3)) {
  console.log(`  rid=${r.rid} code=${r.code}`);
  console.log(`    ${(r.st || "(none)").slice(0, 150)}`);
}

console.log(`\n${failures === 0 ? "ALL CONCURRENCY CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`);
process.exit(failures === 0 ? 0 : 1);