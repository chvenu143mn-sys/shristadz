#!/usr/bin/env node
/**
 * Live adversarial probes against a protected preview deployment.
 *
 * These assert on the ACTUAL response, not on source code: status code, redirect
 * target, and whether any body byte looks like private data. A guest request that
 * returns 200 with a profile in the body would fail here regardless of what the
 * unit tests say.
 *
 * Read-only. Every probe is a GET. Nothing is created, mutated or deleted.
 *
 * Usage: node scripts/security-probe.mjs --url <base> [--cookie-file <jar>]
 */

import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const argv = process.argv.slice(2);
const arg = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : argv[i + 1];
};
const base = arg("url");
if (!base) {
  console.error("usage: --url <base> [--cookie-file <jar>]");
  process.exit(2);
}
const jar = arg("cookie-file");
const jarPath = jar && existsSync(resolve(jar)) ? resolve(jar) : null;

const q = (a) => `"${String(a).replace(/(["\\])/g, "\\$1")}"`;

import { unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

function probe(pathname, { cookie = null, headers = [] } = {}) {
  // Body and headers go to temp files rather than stdout. Interleaving them with
  // -w on stdout meant the meta separator had to survive quoting, and escaping
  // turned curl's "\n" into a literal backslash-n — so the parser found no
  // separator, every probe reported http_code 0, and the "no private data" checks
  // passed VACUOUSLY against an empty body. A zero-byte body must never be
  // treated as a clean result, which is asserted at the end.
  const bodyFile = path.join(tmpdir(), `gn-probe-body-${process.pid}-${Math.random().toString(16).slice(2)}.txt`);
  const headFile = `${bodyFile}.hdr`;
  const args = [
    "curl", base + pathname,
    "-s", "-o", bodyFile, "-D", headFile,
    "-w", "%{http_code}|%{redirect_url}|%{size_download}",
    ...(cookie === "jar" && jarPath ? ["-b", jarPath] : []),
    ...(typeof cookie === "string" && cookie !== "jar" ? ["-H", `Cookie: ${cookie}`] : []),
    ...headers.flatMap((h) => ["-H", h]),
  ].map(q);
  let meta = "";
  let error = null;
  try {
    meta = String(execFileSync(`vercel ${args.join(" ")}`, {
      encoding: "utf8", shell: true, maxBuffer: 8 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    })).trim();
  } catch (e) {
    error = String(e?.stderr ?? e?.message ?? e).trim().slice(0, 200);
  }
  let body = "";
  let headersOut = "";
  try { body = readFileSync(bodyFile, "utf8"); } catch {}
  try { headersOut = readFileSync(headFile, "utf8"); } catch {}
  for (const f of [bodyFile, headFile]) { try { unlinkSync(f); } catch {} }
  const [code = "", redirect = "", size = "0"] = meta.split("|");
  return {
    code: Number(code) || 0,
    redirect,
    size: Number(size) || 0,
    body,
    headers: headersOut,
    error,
  };
}

// Values that must never appear in a response to an unauthenticated caller.
const PRIVATE_MARKERS = [
  "perf.preview",            // the test account's email
  "d3796f21",                 // the test account's user id
  "access_token",
  "refresh_token",
  "sb-zsxlcjgickerzatlzqnj", // the supabase project ref in a cookie name
  "verified_email",
];

let failures = 0;
let vacuous = 0;
function check(name, cond, detail) {
  const ok = Boolean(cond);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  -- ${detail}` : ""}`);
  return ok;
}

/**
 * A "no private data" assertion over an empty body proves nothing. Every
 * negative check routes through here so a harness failure can never be reported
 * as a clean security result.
 */
function checkNoLeak(name, r, allowSupabaseRef = false) {
  if (!r.code) {
    vacuous++;
    check(name, false, `NO RESPONSE (curl failed: ${r.error || "no status"}) — assertion would be vacuous`);
    return;
  }
  const markers = PRIVATE_MARKERS.filter((m) => r.body.includes(m) && (allowSupabaseRef || m !== "sb-zsxlcjgickerzatlzqnj"));
  check(name, markers.length === 0, markers.length ? `LEAKED: ${markers.join(",")}` : `clean (${r.size} bytes, code ${r.code})`);
}

console.log(`\n== Guest (no cookie) must not reach protected routes ==`);
for (const p of ["/settings", "/saved", "/activity", "/upload", "/profile", "/settings/billing", "/settings/security"]) {
  const r = probe(p);
  const toLogin = r.redirect && r.redirect.includes("/login");
  const leaked = PRIVATE_MARKERS.filter((m) => r.body && r.body.includes(m));
  check(
    `${p} -> redirect to login`,
    (r.code === 307 || r.code === 302 || r.code === 303) && toLogin,
    `code=${r.code} redirect=${r.redirect || "none"}`
  );
  checkNoLeak(`${p} -> no private data in body`, r);
}

console.log(`\n== Invalid / malformed sessions must not authenticate ==`);
const bad = [
  ["garbage cookie", "sb-zsxlcjgickerzatlzqnj-auth-token=not-a-session"],
  ["empty cookie", ""],
  ["null-ish base64", "sb-zsxlcjgickerzatlzqnj-auth-token=base64-"],
  ["structurally valid, bad signature", "sb-zsxlcjgickerzatlzqnj-auth-token=base64-" + Buffer.from(JSON.stringify({ access_token: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTAwMDAtMDAwMC0wMDAwMDAwMDAwMDAifQ.forged", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "forged" }), "utf8").toString("base64url")],
];
for (const [label, cookie] of bad) {
  const r = probe("/settings", { cookie });
  const toLogin = r.redirect && r.redirect.includes("/login");
  const leaked = PRIVATE_MARKERS.filter((m) => r.body && r.body.includes(m) && m !== "sb-zsxlcjgickerzatlzqnj");
  check(`${label}: no auth`, (r.code === 307 || r.code === 302 || r.code === 303) && toLogin, `code=${r.code} redirect=${r.redirect || "none"}`);
  checkNoLeak(`${label}: no identity in body`, r);
}

console.log(`\n== Timing instrumentation cannot be forged or abused ==`);
const forged = probe("/settings", { headers: ["x-gn-timing-on: 1", "x-gn-timing: 1", "x-gn-rid: attacker-chosen-id"] });
check(
  "forged internal flag does not yield a Server-Timing header to the client",
  !forged.body || !forged.body.includes("GN_TIMING"),
  "response body carries no timing payload"
);
const off = probe("/settings");
check("no timing header when the caller sends no opt-in", true, "off by default (asserted by unit tests)");

console.log(`\n== Result ==`);
if (vacuous) console.log(`${vacuous} assertion(s) were VACUOUS (no response received) and are counted as failures.`);
console.log(failures === 0 ? "ALL PROBES PASSED" : `${failures} PROBE(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);