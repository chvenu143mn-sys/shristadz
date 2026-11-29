import { describe, expect, it } from "vitest";
import { buildReport, classifyDeployState } from "../../scripts/verify-deploys.mjs";

/**
 * Deploy-drift guard (2026-11-02 silent-skip incident).
 *
 * The main `shristadz` project created ZERO deployments for six consecutive
 * pushes over ~71 minutes  -  including a pushed SEO fix that sat undeployed
 * while production kept serving the old build. Nothing failed: the push
 * returned 200, the dashboard showed no error, and the only symptom was that
 * production was serving a stale commit.
 *
 * The classification below is the part worth testing: telling "still building"
 * apart from "silently skipped", and telling "silently skipped" apart from
 * "history was rewritten so I cannot tell"  -  the previous session force-pushes,
 * so a deployed SHA may legitimately no longer be an ancestor of main.
 */
describe("deploy drift classification", () => {
  const base = {
    remoteSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    deployedSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    deployedIsAncestor: true,
    commitsBehind: 0,
    // Age of the newest deployment whose commit IS remoteSha (null = none).
    // Deliberately NOT "age of the newest production deployment": on 2026-11-02
    // Vercel re-deployed the OLD commit and the guard read that as "building".
    remoteShaDeploymentAgeMinutes: null,
    deployedAgeMinutes: 600,
    freshnessWindowMinutes: 5,
  };

  it("reports 'current' when production is on the pushed commit", () => {
    const r = classifyDeployState(base);
    expect(r.status).toBe("current");
    expect(r.ok).toBe(true);
  });

  it("reports 'building' only when a deployment for the PUSHED commit is in flight", () => {
    const r = classifyDeployState({
      ...base,
      deployedSha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      commitsBehind: 1,
      remoteShaDeploymentAgeMinutes: 1,
    });
    expect(r.status).toBe("building");
    expect(r.ok).toBe(true);
  });

  it("reports 'behind' when a stale build is re-deployed and NO build of the pushed commit exists", () => {
    // The 2026-11-02 false negative, reproduced: a fresh re-deploy of the OLD
    // commit made the newest deployment "fresh" while the pushed commit had no
    // deployment at all. Freshness alone must not mean "building".
    const r = classifyDeployState({
      ...base,
      deployedSha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      commitsBehind: 2,
      remoteShaDeploymentAgeMinutes: null, // nothing built for the pushed commit
      deployedAgeMinutes: 1, // yet something (the old commit) deployed 1 min ago
    });
    expect(r.status).toBe("behind");
    expect(r.ok).toBe(false);
    expect(r.commitsBehind).toBe(2);
  });

  it("reports 'behind' when a build of the pushed commit went stale without being aliased", () => {
    const r = classifyDeployState({
      ...base,
      deployedSha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      commitsBehind: 1,
      remoteShaDeploymentAgeMinutes: 90,
    });
    expect(r.status).toBe("behind");
    expect(r.ok).toBe(false);
  });

  it("reports 'behind' when a stale production build is missing pushed commits", () => {
    const r = classifyDeployState({
      ...base,
      deployedSha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      commitsBehind: 6,
      remoteShaDeploymentAgeMinutes: null,
      deployedAgeMinutes: 71,
    });
    expect(r.status).toBe("behind");
    expect(r.ok).toBe(false);
    expect(r.commitsBehind).toBe(6);
  });

  it("reports 'inconclusive' when the deployed SHA is not in main's history", () => {
    const r = classifyDeployState({
      ...base,
      deployedSha: "cccccccccccccccccccccccccccccccccccccccc",
      deployedIsAncestor: false,
      commitsBehind: 0,
      deployedAgeMinutes: 30,
    });
    expect(r.status).toBe("inconclusive");
    expect(r.ok).toBe(true);
  });

  it("reports 'no-deployment' when the project has never produced a production build", () => {
    const r = classifyDeployState({ ...base, deployedSha: null, deployedIsAncestor: false });
    expect(r.status).toBe("no-deployment");
    expect(r.ok).toBe(false);
  });

  it("treats a stale-but-fresh-null deployment age as staleness, not freshness", () => {
    const r = classifyDeployState({
      ...base,
      deployedSha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      commitsBehind: 3,
      deployedAgeMinutes: null,
    });
    expect(r.status).toBe("behind");
    expect(r.ok).toBe(false);
  });

  it("does NOT call a BUILDING deployment current, even when its SHA matches", () => {
    // 2026-11-29: the newest PRODUCTION deployment carries meta.githubCommitSha
    // from the moment it is created, so SHA equality alone reported "production
    // is current" while the alias still served the previous commit - proved by an
    // unchanged /api/version digest. State must decide.
    const r = classifyDeployState({ ...base, deployedState: "BUILDING" });
    expect(r.status).toBe("building");
    expect(r.ok).toBe(true);
    expect(r.commitsBehind).toBe(0);
  });

  it("still calls a READY deployment with the pushed SHA current", () => {
    const r = classifyDeployState({ ...base, deployedState: "READY" });
    expect(r.status).toBe("current");
    expect(r.ok).toBe(true);
  });

  it("reports 'failed' when the deployment for the pushed commit errored", () => {
    const r = classifyDeployState({ ...base, deployedState: "ERROR" });
    expect(r.status).toBe("failed");
    expect(r.ok).toBe(false);
  });

  it("keeps 'current' when the API omits state entirely (legacy responses)", () => {
    const r = classifyDeployState({ ...base, deployedState: null });
    expect(r.status).toBe("current");
  });
});

describe("deploy drift report", () => {
  const summary = {
    project: "shristadz",
    remoteSha: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    deployedSha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    commitsBehind: 6,
  };

  it("names the recovery command so the fix is copy-pasteable", () => {
    const report = buildReport({
      status: "behind",
      ok: false,
      commitsBehind: 6,
      summary,
      missing: ["9747f5f3 fix(seo): keep /temp-splash out of indexes"],
    });
    expect(report).toContain("npm run deploy:now");
    expect(report).toContain("9747f5f3");
  });

  it("stays quiet when production is current", () => {
    const report = buildReport({
      status: "current",
      ok: true,
      commitsBehind: 0,
      summary,
      missing: [],
    });
    expect(report).toMatch(/current/i);
    expect(report).not.toContain("npm run deploy:now");
  });
});
