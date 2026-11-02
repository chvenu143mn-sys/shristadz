#!/usr/bin/env node
// deploy-now.mjs — force a production deployment of the CURRENT pushed commit.
//
// Recovery for the silent-skip failure mode documented in AGENTS.md > Deploy
// notes: a push can return 200 while Vercel creates NO deployment (2026-11-02:
// six consecutive pushes over ~71 minutes on the main project). `verify:deploys`
// detects it; this command fixes it.
//
// It deliberately deploys by GIT SOURCE (repoId + ref + sha) rather than
// uploading the working directory, so production stays tied to a real commit and
// the next `verify:deploys` run can confirm it. `vercel redeploy` is NOT used:
// that rebuilds the previous  -  i.e. stale  -  deployment.
//
// Usage:
//   node scripts/deploy-now.mjs                # deploy origin/main tip
//   node scripts/deploy-now.mjs --ref main     # deploy a specific ref
//   node scripts/deploy-now.mjs --sha <sha>    # deploy an exact commit
//   node scripts/deploy-now.mjs --yes          # skip the confirmation prompt
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

const DEFAULT_PROJECT = "shristadz";
const DEFAULT_ORG = "getnayiofficial-9747s-projects";
const REF = "main";

function git(args) {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

function fail(message) {
  console.error(`deploy-now: ${message}`);
  process.exit(1);
}

function findVercelToken() {
  if (process.env.VERCEL_TOKEN) return process.env.VERCEL_TOKEN;
  const candidates = [
    process.env.APPDATA && join(process.env.APPDATA, "com.vercel.cli", "Data", "auth.json"),
    join(homedir(), ".local", "share", "com.vercel.cli", "auth.json"),
    join(homedir(), ".vercel", "auth.json"),
  ].filter(Boolean);
  for (const p of candidates) {
    if (existsSync(p)) {
      try {
        const token = JSON.parse(readFileSync(p, "utf8")).token;
        if (token) return token;
      } catch {
        /* keep looking */
      }
    }
  }
  return null;
}

async function api(path, token, init) {
  const res = await fetch(`https://api.vercel.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

async function main() {
  const argv = process.argv.slice(2);
  const refIndex = argv.indexOf("--ref");
  const ref = refIndex >= 0 ? argv[refIndex + 1] : REF;
  const shaIndex = argv.indexOf("--sha");
  const explicitSha = shaIndex >= 0 ? argv[shaIndex + 1] : null;
  const assumeYes = argv.includes("--yes");
  const dryRun = argv.includes("--dry-run");
  const projIndex = argv.indexOf("--project");
  const project = projIndex >= 0 ? argv[projIndex + 1] : DEFAULT_PROJECT;
  const org = process.env.VERCEL_ORG_ID || DEFAULT_ORG;

  const token = findVercelToken();
  if (!token) fail("no Vercel token found. Run `vercel login`, or set VERCEL_TOKEN.");

  let sha;
  try {
    sha = explicitSha ?? git(["rev-parse", `origin/${ref}`]);
  } catch {
    fail(`cannot resolve 'origin/${ref}'. Run \`git fetch\` first, or pass --sha <sha>.`);
  }
  const subject = git(["log", "-1", "--format=%s", sha]);

  const proj = await api(`/v9/projects/${encodeURIComponent(project)}?teamId=${org}`, token);
  if (proj.status !== 200) fail(`project lookup failed (${proj.status}): ${proj.body?.error?.message}`);
  const link = proj.body.link ?? {};
  if (!link.repoId) fail(`project '${project}' is not linked to a Git repo — cannot deploy by source.`);

  console.log(`deploy-now: forcing a PRODUCTION deployment`);
  console.log(`  project : ${project}`);
  console.log(`  ref     : ${ref}`);
  console.log(`  commit  : ${sha.slice(0, 9)}  ${subject}`);
  console.log("");

  if (dryRun) {
    console.log("deploy-now: --dry-run - resolved the git source and project link; nothing deployed.");
    process.exitCode = 0;
    return;
  }

  if (!assumeYes) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question("Proceed? [y/N] ");
    rl.close();
    if (!/^y(es)?$/i.test(answer.trim())) fail("aborted.");
  }

  const created = await api(`/v13/deployments?teamId=${org}&forceNew=1`, token, {
    method: "POST",
    body: JSON.stringify({
      name: project,
      project: proj.body.id,
      target: "production",
      gitSource: {
        type: "github",
        repoId: link.repoId,
        ref,
        sha,
        org: link.org,
      },
    }),
  });

  if (created.status >= 300) {
    const code = created.body?.error?.code ?? "";
    const message = created.body?.error?.message ?? "(no message)";
    if (created.status === 402 || code === "api-deployments-free-per-day") {
      fail(
        `deployment creation blocked by the Hobby deployment cap (${created.status}): ${message}\n` +
          "  The git-source path is NOT exempt from the 100/day account limit.\n" +
          "  Wait until old deployments age out of the rolling 24h window, then re-run.\n" +
          "  See AGENTS.md > Deploy notes > Playbook (Last-resort)."
      );
    }
    fail(`deployment creation failed (${created.status}): ${message}`);
  }

  const { id, url } = created.body;
  console.log(`deploy-now: created ${id}`);
  console.log(`  url    : https://${url}`);
  console.log("");
  console.log("  Waiting for READY, then run `npm run verify:deploys` to confirm.");

  for (let i = 0; i < 60; i++) {
    const d = await api(`/v13/deployments/${id}?teamId=${org}`, token);
    const state = d.body?.readyState ?? d.body?.status;
    if (state === "READY") {
      console.log(`deploy-now: READY. ${(d.body.alias ?? []).join(", ") || url}`);
      process.exitCode = 0;
      return;
    }
    if (state === "ERROR" || state === "CANCELED") {
      fail(`deployment ended ${state}: ${d.body?.errorMessage ?? "(no message)"}`);
    }
    await new Promise((r) => setTimeout(r, 15000));
  }
  fail("timed out waiting for the deployment to become READY.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
