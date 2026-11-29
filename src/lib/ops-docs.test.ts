import { describe, expect, it } from "vitest";
import { verifyOpsDocs } from "../../scripts/verify-ops-docs.mjs";

describe("verifyOpsDocs", () => {
  it("fails when the detailed health route is presented as the public target", () => {
    const result = verifyOpsDocs({
      "docs/ops/incident-response.md": "external uptime check: use /api/health/detailed",
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join("\n")).toContain("/api/health/detailed");
  });

  it("accepts the admin-only detailed route when both public endpoints are named", () => {
    const result = verifyOpsDocs({
      "docs/uiux-spec/04-admin-app.md":
        "GET /api/health/detailed (admin-only; public liveness/readiness are /api/health/live and /api/health/ready)",
    });
    expect(result.ok).toBe(true);
  });

  it("fails stale feature flag admin surfaces", () => {
    const result = verifyOpsDocs({
      "docs/uiux-spec/04-admin-app.md": "open /feature-flags and POST /api/feature-flags",
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join("\n")).toContain("/feature-flags");
  });

  it("accepts docs that mention the removed route only as nonexistent", () => {
    const result = verifyOpsDocs({
      "docs/uiux-spec/04-admin-app.md": "/api/feature-flags do not exist",
    });
    expect(result.ok).toBe(true);
  });

  it("does not flag a reference to the main app feature-flags module", () => {
    const result = verifyOpsDocs({
      "docs/ops/on-call.md": "the registry lives in `src/lib/feature-flags.ts`",
    });
    expect(result.ok).toBe(true);
  });
});
