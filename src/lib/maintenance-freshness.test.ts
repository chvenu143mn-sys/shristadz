import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(resolve(process.cwd(), "src", "middleware.ts"), "utf8");

function rewriteBlock(): string {
  const start = source.indexOf("const rewrite = NextResponse.rewrite");
  expect(start, "maintenance rewrite block not found").toBeGreaterThan(-1);
  const end = source.indexOf("return respond(rewrite", start);
  expect(end, "end of maintenance rewrite block not found").toBeGreaterThan(start);
  return source.slice(start, end);
}

describe("maintenance state freshness", () => {
  it("keeps both cache layers inside a two-second freshness budget", () => {
    const local = source.match(/MAINTENANCE_CACHE_MS\s*=\s*([\d_]+)/);
    const shared = source.match(/MAINTENANCE_REDIS_TTL_SECONDS\s*=\s*([\d_]+)/);
    expect(local, "MAINTENANCE_CACHE_MS not found").not.toBeNull();
    expect(shared, "MAINTENANCE_REDIS_TTL_SECONDS not found").not.toBeNull();
    expect(Number(local![1].replace(/_/g, ""))).toBeLessThanOrEqual(2_000);
    expect(Number(shared![1].replace(/_/g, ""))).toBeLessThanOrEqual(2);
  });

  it("sends no-store on the maintenance rewrite so the CDN cannot freeze the old state", () => {
    expect(rewriteBlock()).toMatch(/["']?Cache-Control["']?\s*:\s*["'][^"']*no-store/);
  });
});
