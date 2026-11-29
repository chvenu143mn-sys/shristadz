#!/usr/bin/env node
// verify-deploys.mjs — production deploy-drift guard.
//
// On 2026-11-02 the main `shristadz` project created ZERO deployments for six
// consecutive pushes over ~71 minutes. Nothing failed visibly: the push returned
// 200, the GitHub webhook looked delivered, the dashboard showed no record, and
// production kept serving an older build. Among the commits that never deployed
// was a pushed SEO fix (a `robots: "noindex, nofollow"` on a dev-only route),
// so the symptom was only found by probing production by hand.
//
// That is the same silent-skip class AGENTS.md already records for over-frequent
// cron schedules and for the missing push-webhook incident  -  Vercel can drop a
// deployment with no visible error. Nothing local can prevent the drop; what this
// gate does is make it DETECTABLE, by comparing the latest production deployment's
// commit against origin/main.
//
// It needs network + auth (Vercel API), so it is NOT wired into pre-commit or CI.
// Run it on demand after a push, or from `npm run verify:deploys`.
//
// Usage:
//   node scripts/verify-deploys.mjs                    # check origin/main vs prod
//   node scripts/verify-deploys.mjs --ref HEAD         # compare a different ref
//   node scripts/verify-deploys.mjs --json             # machine-readable output
//   node scripts/verify-deploys.mjs --project <id|name>
//
// Exit code 0 = current / building / inconclusive (never a false alarm).
// Exit code 1 = behind or no-deployment (production is genuinely stale).
//
// "building" requires a recent deployment FOR THE PUSHED COMMIT. It is not
// inferred from the age of the newest production deployment  -  on 2026-11-02
// Vercel re-deployed the OLD commit a minute before the check, which made the
// naive version claim "likely still building" for a push that had no deployment
// at all (a false negative). See src/lib/deploy-drift.test.ts.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const DEFAULT_PROJECT = "shristadz";
const DEFAULT_ORG = "getnayiofficial-9747s-projects";

// Vercel states that mean "a build exists but cannot serve traffic yet", and
// those that mean "it will never serve traffic". A deployment record carries
// meta.githubCommitSha from the moment it is created, so matching SHAs alone
// says nothing about whether the build has finished: on 2026-11-29 this gate
// declared "production is current" for a BUILDING deployment while the alias
// still served the previous commit (proved by an unchanged /api/version
// digest). State has to take part in the verdict.
const PENDING_DEPLOY_STATES = new Set(["QUEUED", "BUILDING", "INITIALIZING", "PENDING"]);
const FAILED_DEPLOY_STATES = new Set(["ERROR", "CANCELED"]);

export function classifyDeployState({
  remoteSha,
  deployedSha,
  deployedState = /** @type {string | null} */ (null),
  deployedIsAncestor,
  commitsBehind,
  remoteShaDeploymentAgeMinutes,
  deployedAgeMinutes,
  freshnessWindowMinutes,
}) {
  const state = typeof deployedState === "string" ? deployedState.toUpperCase() : null;
  if (!deployedSha) {
    return { status: "no-deployment", ok: false, commitsBehind: 0, deployedState: state };
  }
  if (deployedSha === remoteSha) {
    if (state && FAILED_DEPLOY_STATES.has(state)) {
      return { status: "failed", ok: false, commitsBehind: 0, deployedState: state };
    }
    if (state && PENDING_DEPLOY_STATES.has(state)) {
      return { status: "building", ok: true, commitsBehind: 0, deployedState: state };
    }
    return { status: "current", ok: true, commitsBehind: 0, deployedState: state };
  }
  if (!deployedIsAncestor) {
    // The previous session force-pushes and rebases shared history, so the
    // deployed SHA legitimately may no longer be in main's ancestry. Refusing to
    // guess is the whole point  -  a false "behind" here would be noise.
    return { status: "inconclusive", ok: true, commitsBehind: 0 };
  }
  // "building" requires evidence that a deployment for the PUSHED commit exists
  // and is in flight. Freshness of the newest production deployment is NOT that
  // evidence: on 2026-11-02 Vercel re-deployed the old commit a minute before the
  // check, and keying off its age made the guard claim "likely still building"
  // for a push that had no deployment at all. That false negative is the bug
  // this branch exists to avoid.
  const remoteShaDeployIsFresh =
    typeof remoteShaDeploymentAgeMinutes === "number" &&
    remoteShaDeploymentAgeMinutes <= freshnessWindowMinutes;
  if (remoteShaDeployIsFresh) {
    return { status: "building", ok: true, commitsBehind };
  }
  // deployedAgeMinutes is retained for diagnostics only  -  it never decides.
  void deployedAgeMinutes;
  return { status: "behind", ok: false, commitsBehind };
}

export function buildReport({ status, ok, commitsBehind, deployedState = null, summary, missing }) {
  const lines = [];
  if (status === "current") {
    return `verify-deploys: production is current on ${summary.project} (${short(summary.deployedSha)}).`;
  }
  if (status === "failed") {
    return (
      `verify-deploys: the production deployment for ${short(summary.remoteSha)} ` +
      `${deployedState ?? "FAILED"} - production is NOT serving it. Inspect the build, then re-run.`
    );
  }
  if (status === "building") {
    if (commitsBehind === 0) {
      return (
        `verify-deploys: the deployment for ${short(summary.remoteSha)} on ${summary.project} is ` +
        `${deployedState ?? "still building"} - production has not switched to it yet. Re-run shortly.`
      );
    }
    return (
      `verify-deploys: production on ${summary.project} is ${commitsBehind} commit(s) behind ` +
      `${short(summary.remoteSha)} but the deployment is fresh - likely still building. Re-run shortly.`
    );
  }
  if (status === "inconclusive") {
    return (
      `verify-deploys: production is on ${short(summary.deployedSha)}, which is not in ` +
      `${summary.project}'s main history (history was rewritten). Cannot compare - not a failure.`
    );
  }
  lines.push(
    `verify-deploys: production on ${summary.project} is STALE.`,
    `  production : ${short(summary.deployedSha)}`,
    `  main       : ${short(summary.remoteSha)}  (${commitsBehind} commit(s) undeployed)`
  );
  if (missing.length > 0) {
    lines.push("", "  Undeployed commits:");
    for (const m of missing.slice(0, 10)) lines.push(`    ${m}`);
    if (missing.length > 10) lines.push(`    ...and ${missing.length - 10} more`);
  }
  lines.push(
    "",
    "  This is the silent-skip failure mode: the push looked fine, but Vercel",
    "  created no deployment (Hobby plan, webhook drop, or account limits).",
    "  Recover by forcing a production deployment from the current main:",
    "",
    "    npm run deploy:now",
    "",
    "  Then re-run this check. See AGENTS.md > Deploy notes."
  );
  return lines.join("\n");
}

function short(sha) {
  return typeof sha === "string" && sha.length >= 9 ? sha.slice(0, 9) : String(sha);
}

function git(args, cwd) {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

function tryGit(args, cwd) {
  try {
    return { ok: true, out: git(args, cwd) };
  } catch {
    return { ok: false, out: "" };
  }
}

// The CLI writes auth.json under %APPDATA%\com.vercel.cli\Data on win32 and
// ~/.local/share/com.vercel.cli on POSIX. Only the token is read, and it is
// never printed.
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

async function vercelGet(path, token) {
  const res = await fetch(`https://api.vercel.com${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

async function resolveProductionDeployment(project, org, token) {
  const { status, body } = await vercelGet(
    `/v6/deployments?app=${encodeURIComponent(project)}&target=production&limit=1&teamId=${encodeURIComponent(org)}`,
    token
  );
  if (status !== 200) {
    throw new Error(`Vercel API ${status}: ${body?.error?.message ?? "deployment lookup failed"}`);
  }
  const d = (body.deployments ?? [])[0];
  return d
    ? {
        sha: (d.meta ?? {}).githubCommitSha ?? null,
        created: d.created ?? null,
        // A deployment record carries its commit SHA from creation, so the SHA
        // alone cannot distinguish "live" from "still compiling".
        state: d.state ?? d.readyState ?? null,
      }
    : null;
}

// Newest deployment (any target/state) created for a specific commit. This is
// the signal that separates "a build of the pushed commit is in flight" from
// "the stale commit happened to be re-deployed a minute ago".
async function resolveDeploymentForSha(project, org, token, sha) {
  const { status, body } = await vercelGet(
    `/v6/deployments?app=${encodeURIComponent(project)}&limit=20&sha=${encodeURIComponent(sha)}&teamId=${encodeURIComponent(org)}`,
    token
  );
  if (status !== 200) return null;
  const deployments = body.deployments ?? [];
  if (deployments.length === 0) return null;
  // API returns newest first; pre-production/streaming records only keep a
  // readyState, so treat anything not obviously terminal as still in flight.
  const d = deployments[0];
  const state = d.state ?? d.readyState ?? null;
  return {
    state,
    created: d.created ?? null,
    failed: state === "ERROR" || state === "CANCELED",
  };
}

async function main() {
  const argv = process.argv.slice(2);
  const asJson = argv.includes("--json");
  const refIndex = argv.indexOf("--ref");
  const ref = refIndex >= 0 ? argv[refIndex + 1] : "origin/main";
  const projIndex = argv.indexOf("--project");
  const project = projIndex >= 0 ? argv[projIndex + 1] : DEFAULT_PROJECT;
  const org = process.env.VERCEL_ORG_ID || DEFAULT_ORG;
  const freshnessWindowMinutes = Number(process.env.DEPLOY_FRESHNESS_MINUTES ?? 5);
  const cwd = process.cwd();

  const token = findVercelToken();
  if (!token) {
    console.error(
      "verify-deploys: no Vercel token found. Run `vercel login`, or set VERCEL_TOKEN. Skipping."
    );
    process.exit(0);
  }

  const remote = tryGit(["rev-parse", ref], cwd);
  if (!remote.ok) {
    console.error(`verify-deploys: cannot resolve ref '${ref}'. Run \`git fetch\` first. Skipping.`);
    process.exit(0);
  }
  const remoteSha = remote.out;

  let deployed;
  try {
    deployed = await resolveProductionDeployment(project, org, token);
  } catch (err) {
    console.error(`verify-deploys: ${err.message}. Skipping (network/auth, not a repo defect).`);
    process.exit(0);
  }

  let deployedIsAncestor = false;
  let commitsBehind = 0;
  if (deployed?.sha) {
    if (deployed.sha === remoteSha) {
      deployedIsAncestor = true;
    } else {
      const ancestor = tryGit(["merge-base", "--is-ancestor", deployed.sha, remoteSha], cwd);
      deployedIsAncestor = ancestor.ok;
      if (deployedIsAncestor) {
        const count = tryGit(["rev-list", "--count", `${deployed.sha}..${remoteSha}`], cwd);
        commitsBehind = count.ok ? Number(count.out) : 0;
      }
    }
  }

  const deployedAgeMinutes =
    deployed?.created != null ? (Date.now() - deployed.created) / 60000 : null;

  // Evidence used to distinguish "building" from "behind": does a deployment
  // exist for the PUSHED commit, and how recent is it? Only a recent, non-failed
  // deployment for remoteSha counts as "in flight".
  let remoteShaDeploymentAgeMinutes = null;
  if (deployed?.sha !== remoteSha) {
    const forRemote = await resolveDeploymentForSha(project, org, token, remoteSha);
    if (forRemote && !forRemote.failed && forRemote.created != null) {
      remoteShaDeploymentAgeMinutes = (Date.now() - forRemote.created) / 60000;
    }
  }

  const result = classifyDeployState({
    remoteSha,
    deployedSha: deployed?.sha ?? null,
    deployedState: deployed?.state ?? null,
    deployedIsAncestor,
    commitsBehind,
    remoteShaDeploymentAgeMinutes,
    deployedAgeMinutes,
    freshnessWindowMinutes,
  });

  const missing = [];
  if (result.status === "behind" && deployed?.sha) {
    const log = tryGit(["log", "--oneline", `${deployed.sha}..${remoteSha}`], cwd);
    if (log.ok && log.out) missing.push(...log.out.split("\n"));
  }

  const summary = { project, remoteSha, deployedSha: deployed?.sha ?? null, commitsBehind };
  const report = buildReport({ ...result, summary, missing });

  if (asJson) {
    console.log(JSON.stringify({ ...result, ...summary, missing }, null, 2));
  } else if (result.ok) {
    console.log(report);
  } else {
    console.error(report);
  }
  // Set exitCode rather than calling process.exit(): a hard exit while undici
  // still holds keep-alive sockets trips a libuv assertion on Windows
  // (UV_HANDLE_CLOSING). The loop drains on its own within a few seconds.
  process.exitCode = result.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
