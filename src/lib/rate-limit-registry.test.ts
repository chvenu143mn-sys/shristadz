import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  MAIN_ROUTE_SPECS,
  ROUTE_DEFINITIONS,
  definitionsForKey,
  findDefinition,
  matchRoute,
  registrySummary,
  routeKeyFromPattern,
  type RegistryMethod,
} from "./rate-limit-registry";

/**
 * Route-coverage gate for the main app.
 *
 * The rate-limit registry is only trustworthy if it is derived from the real
 * route tree. This test walks `src/app/api/**\/route.ts`, extracts every
 * exported HTTP handler, and fails when:
 *
 *   - a route file is missing from the registry,
 *   - a method exported by a route file has no policy,
 *   - a registry pattern has no route file (stale entry),
 *   - two specs produce the same (key, method) pair,
 *   - a main-app key is not the deterministic `routeKeyFromPattern(pattern)`.
 *
 * `npm run verify:rate-limits` runs the same checks and writes a report.
 */

const API_DIR = join(process.cwd(), "src", "app", "api");
const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;

type RouteFile = {
  file: string;
  pattern: string;
  canonical: string;
  methods: string[];
};

function walk(dir: string, base: string = dir): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, base));
    else if (entry.name === "route.ts" || entry.name === "route.tsx") {
      out.push(full.slice(base.length).replace(/\\/g, "/"));
    }
  }
  return out;
}

function exportedMethods(source: string): string[] {
  const found = new Set<string>();
  const re = /export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(source))) found.add(match[1]!);
  return [...found];
}

/** `/api/users/[id]` and `/api/users/[userId]` are the same route shape. */
function canonical(pattern: string): string {
  return pattern.replace(/\[[^\]]+\]/g, "[]").replace(/\/+$/, "");
}

function discover(dir: string): RouteFile[] {
  return walk(dir).map((file) => {
    const pattern = `/api${file.replace(/\/route\.tsx?$/, "")}`;
    const methods = exportedMethods(readFileSync(join(dir, file), "utf8"));
    return { file, pattern, canonical: canonical(pattern), methods };
  });
}

const routeFiles = discover(API_DIR);
const specsByCanonical = new Map(MAIN_ROUTE_SPECS.map((s) => [canonical(s.pattern), s]));

describe("main-app rate-limit registry", () => {
  it("discovers the route tree (sanity)", () => {
    expect(routeFiles.length).toBeGreaterThan(90);
  });

  it("every API route file is classified in the registry", () => {
    const missing = routeFiles
      .filter((r) => !specsByCanonical.has(r.canonical))
      .map((r) => r.pattern);
    expect(missing, `Unclassified main-app routes:\n${missing.join("\n")}`).toEqual([]);
  });

  it("every exported HTTP method has an explicit policy", () => {
    const missing: string[] = [];
    for (const route of routeFiles) {
      const spec = specsByCanonical.get(route.canonical);
      if (!spec) continue;
      for (const method of route.methods) {
        const exact = spec.defaults[method as RegistryMethod];
        const wildcard = spec.defaults["*"];
        if (!exact && !wildcard) missing.push(`${route.pattern} ${method}`);
      }
    }
    expect(missing, `Methods without a rate-limit policy:\n${missing.join("\n")}`).toEqual([]);
  });

  it("has no stale registry entries without a route file", () => {
    const onDisk = new Set(routeFiles.map((r) => r.canonical));
    const stale = MAIN_ROUTE_SPECS.filter((s) => !onDisk.has(canonical(s.pattern))).map(
      (s) => s.pattern
    );
    expect(stale, `Registry entries with no route file:\n${stale.join("\n")}`).toEqual([]);
  });

  it("derives every main-app key from its pattern (no hidden aliases)", () => {
    const mainDefinitions = ROUTE_DEFINITIONS.filter((d) => d.app === "main");
    expect(mainDefinitions.length).toBeGreaterThan(0);
    for (const definition of mainDefinitions) {
      expect(definition.key, definition.pattern).toBe(routeKeyFromPattern(definition.pattern));
    }
    for (const spec of MAIN_ROUTE_SPECS) {
      expect(spec.key, `${spec.pattern} must not override its derived key`).toBeUndefined();
    }
  });

  it("has no duplicate (key, method) definitions", () => {
    const seen = new Map<string, string>();
    const duplicates: string[] = [];
    for (const definition of ROUTE_DEFINITIONS) {
      const id = `${definition.app}:${definition.key}:${definition.method}`;
      if (seen.has(id)) duplicates.push(`${id} (${seen.get(id)} + ${definition.pattern})`);
      else seen.set(id, definition.pattern);
    }
    expect(duplicates, `Duplicate rate-limit definitions:\n${duplicates.join("\n")}`).toEqual([]);
  });

  it("resolves concrete paths to the intended key, including the legal-version split", () => {
    expect(matchRoute("main", "/api/users/abc", "GET")?.definition.key).toBe("users-id");
    expect(matchRoute("main", "/api/legal/privacy", "GET")?.definition.key).toBe("legal-slug");
    expect(matchRoute("main", "/api/legal/versions/v1", "GET")).toBeNull();
    expect(matchRoute("main", "/api/videos/abc/comments", "POST")?.definition.key).toBe(
      "videos-id-comments"
    );
    expect(matchRoute("main", "/api/deals", "GET")?.definition.key).toBe("deals");
    expect(matchRoute("main", "/api/deals/abc", "GET")?.definition.key).toBe("deals-id");
    expect(matchRoute("main", "/api/unknown", "GET")).toBeNull();
  });

  it("HEAD falls back to the GET policy", () => {
    const head = matchRoute("main", "/api/feed", "HEAD");
    const get = matchRoute("main", "/api/feed", "GET");
    expect(head?.definition.default).toEqual(get?.definition.default);
  });

  it("covers both apps with a non-trivial method count", () => {
    const summary = registrySummary();
    expect(summary.main.routes).toBe(MAIN_ROUTE_SPECS.length);
    expect(summary.main.methods).toBeGreaterThanOrEqual(summary.main.routes);
    expect(summary.admin.methods).toBeGreaterThan(0);
  });

  it("keeps webhook limits generous enough for provider retries", () => {
    const bunny = findDefinition("main", "webhooks-bunny", "POST");
    const razorpay = findDefinition("main", "webhooks-razorpay", "POST");
    expect(bunny?.default.limit).toBeGreaterThanOrEqual(60);
    expect(razorpay?.default.limit).toBeGreaterThanOrEqual(120);
  });

  it("keeps cron routes on a global counter", () => {
    for (const key of ["cron-account-cleanup", "cron-subscription-reconcile", "cron-subscription-reminders"]) {
      const defs = definitionsForKey("main", key);
      expect(defs.length).toBeGreaterThan(0);
      for (const def of defs) expect(def.default.scope).toBe("global");
    }
  });
});
