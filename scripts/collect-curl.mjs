#!/usr/bin/env node
/**
 * Collect timed samples through `vercel curl`.
 *
 * WHY NOT THE PLAIN NODE COLLECTOR
 * The preview deployments have `deploymentProtection: vercel_authentication`,
 * so an unauthenticated request never reaches the app. The Vercel CLI performs
 * the SSO exchange for us. curl's `-w %{json}` also reports the socket-level
 * numbers (`time_connect`, `time_appconnect`) that matter for separating
 * connection setup from server work, which the node collector cannot see.
 *
 * The output schema is deliberately identical to `measure-lifecycle.mjs`, so
 * `classify-lifecycle.mjs` consumes either collector unchanged.
 *
 * Usage:
 *   node scripts/collect-curl.mjs --url <url> --cookie-file <path> \
 *     --n 25 --gap 6000 --out lifecycle.json
 */

import { writeFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { tmpdir } from "node:os";
import path from "node:path";

const argv = process.argv.slice(2);
const arg = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : argv[i + 1];
};

const url = arg("url");
if (!url) {
  console.error("usage: --url <url> --cookie-file <path> [--n 25] [--gap 6000] [--out out.json] [--label warm]");
  process.exit(2);
}
const cookieFile = arg("cookie-file");
// Passed to curl as `-b <file>`, never as `-H "Cookie: ..."`. The value contains
// `;` and spaces, so a header form is split into separate argv entries by the
// shell and the request silently goes out with a mangled cookie — which is
// exactly what happened on the first attempt. `-b` also keeps the credential
// out of the process listing.
const jar = cookieFile ? resolve(cookieFile) : null;
const N = Number(arg("n", "25"));
const GAP = Number(arg("gap", "6000"));
const OUT = resolve(arg("out", "lifecycle.json"));
const LABEL = arg("label", "run");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r1 = (v) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null);
const hdrFile = path.join(tmpdir(), `gn-hdr-${process.pid}-${Date.now()}.txt`);

function headerValue(name) {
  try {
    const raw = readFileSync(hdrFile, "utf8");
    // Take the LAST header block: redirects append blocks and we want the final one.
    const blocks = raw.split(/\r?\n\r?\n/).filter((b) => b.trim());
    const block = blocks.length ? blocks[blocks.length - 1] : raw;
    const re = new RegExp(`^${name}:\\s*(.*)$`, "im");
    const m = block.match(re);
    return m ? m[1].trim() : null;
  } catch {
    return null;
  }
}

// Windows cmd splits argv on spaces, so every argument is quoted explicitly.
// Unquoted `-H "accept: text/html"` reaches curl as `-H accept:` plus a stray
// `text/html`, which curl reports as a malformed header and exits non-zero.
// Node's `shell: true` joins argv without adding quotes, so we add them here.
const q = (a) => `"${String(a).replace(/(["\\])/g, "\\$1")}"`;

function probe(index, waitedMs) {
  const startedAt = new Date().toISOString();
  const argvAll = [
    "curl", url,
    "-s", "-o", "NUL",
    "-D", hdrFile,
    "-w", "%{json}",
    ...(jar ? ["-b", jar] : []),
    "--",
    "-H", "x-gn-timing: 1",
    "-H", "accept: text/html",
  ].map(q);
  let raw = "";
  let err = null;
  const t0 = process.hrtime.bigint();
  try {
    raw = execFileSync(`vercel ${argvAll.join(" ")}`, {
      encoding: "utf8",
      shell: true,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (e) {
    const stderr = e?.stderr ? String(e.stderr).trim().slice(0, 300) : "";
    err = stderr || String(e?.message ?? e).slice(0, 300);
  }
  const wallMs = Number(process.hrtime.bigint() - t0) / 1e6;

  let j = {};
  try {
    // The CLI may prefix progress output; the JSON object is the last {...} line.
    const start = raw.lastIndexOf('{"certs"');
    j = JSON.parse(start === -1 ? raw : raw.slice(start));
  } catch {
    err = err ?? "could not parse curl timing json";
  }

  const connect = Number(j.time_connect) || null;
  const tls = Number(j.time_appconnect) || null;
  return {
    index,
    label: LABEL,
    waitedMs: r1(waitedMs),
    startedAt,
    wallMs: r1(wallMs),
    status: Number(j.response_code) || null,
    // curl reports seconds; the rest of the toolchain speaks milliseconds.
    headersMs: r1(Number(j.time_pretransfer) * 1000),
    firstByteMs: r1(Number(j.time_starttransfer) * 1000),
    completeMs: r1(Number(j.time_total) * 1000),
    tcpMs: r1(connect === null ? null : connect * 1000),
    tlsMs: r1(connect === null || tls === null ? null : (tls - connect) * 1000),
    redirects: Number(j.num_redirects) || 0,
    bytes: Number(j.size_download) || 0,
    rid: headerValue("x-gn-rid"),
    vercelId: headerValue("x-vercel-id"),
    serverTiming: headerValue("server-timing"),
    error: err,
  };
}

const samples = [];
let prevEnd = Date.now();
for (let i = 0; i < N; i++) {
  if (i > 0) await sleep(GAP);
  const waited = Date.now() - prevEnd;
  const s = probe(i, waited);
  prevEnd = Date.now();
  samples.push(s);
  console.error(
    `[${i + 1}/${N}] ${s.label} status=${s.status} fb=${s.firstByteMs}ms total=${s.completeMs}ms waited=${s.waitedMs}ms${s.error ? ` ERR ${s.error}` : ""}`
  );
}
rmSync(hdrFile, { force: true });

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ url, label: LABEL, capturedAt: new Date().toISOString(), samples }, null, 2), "utf8");
console.error(`\nwrote ${OUT} (${samples.length} samples)`);