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
    deployedAgeMinutes: 600,
    freshnessWindowMinutes: 5,
  };

  it("reports 'current' when production is on the pushed commit", () => {
    const r = classifyDeployState(base);
    expect(r.status).toBe("current");
    expect(r.ok).toBe(true);
  });

  it("reports 'building' for a just-triggered deploy instead of crying wolf", () => {
    const r = classifyDeployState({
      ...base,
      deployedSha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      commitsBehind: 1,
      deployedAgeMinutes: 1,
    });
    expect(r.status).toBe("building");
    expect(r.ok).toBe(true);
  });

  it("reports 'behind' when a stale production build is missing pushed commits", () => {
    const r = classifyDeployState({
      ...base,
      deployedSha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      commitsBehind: 6,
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
