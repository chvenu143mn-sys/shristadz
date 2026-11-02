import { describe, it, expect } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ADMIN_RATE_LIMITS,
  ROUTE_DEFINITIONS,
  methodsForKey,
  patternForKey,
  routeKeyFromPath,
} from "./rate-limit-config";
import {
  ADMIN_POLICY_CATEGORIES,
  ADMIN_ROUTE_SPECS,
  ROUTE_DEFINITIONS as SHARED_DEFINITIONS,
  definitionsForKey,
  findDefinition,
  matchRoute,
  type RegistryMethod,
} from "./rate-limit-registry";

/**
 * Admin route-coverage gate.
 *
 * Walks every admin API route file, extracts the exported HTTP handlers and
 * proves each one resolves to a registered policy with an explicit default.
 * Unlike the previous version this includes `/api/admin-rate-limits` itself —
 * the management API must be rate limited like every other admin route.
 */

// Anchored deterministically, never bare process.cwd(): the root `npm test`
// script runs this suite from the repo root (vitest run --config
// apps/admin/vitest.config.ts), where a cwd-relative "src/app/api" resolves to
// the MAIN app's route tree and every walk is silently wrong. Probing both
// candidate roots for an admin-only route settles it from any working
// directory. (`import.meta.url` is not usable here: this suite runs under
// happy-dom, where vitest exposes it as a non-file path.)
function resolveApiDir(): string {
  const candidates = [
    join(process.cwd(), "src", "app", "api"), // invoked from apps/admin
    join(process.cwd(), "apps", "admin", "src", "app", "api"), // invoked from repo root
  ];
  for (const candidate of candidates) {
    if (existsSync(join(candidate, "admin-rate-limits", "route.ts"))) return candidate;
  }
  return candidates[0]!;
}

const API_DIR = resolveApiDir();

type RouteFile = { file: string; pattern: string; canonical: string; methods: string[] };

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

function canonical(pattern: string): string {
  return pattern.replace(/\[[^\]]+\]/g, "[]").replace(/\/+$/, "");
}

const routeFiles: RouteFile[] = walk(API_DIR).map((file) => {
  const pattern = `/api${file.replace(/\/route\.tsx?$/, "")}`;
  return {
    file,
    pattern,
    canonical: canonical(pattern),
    methods: exportedMethods(readFileSync(join(API_DIR, file), "utf8")),
  };
});

const specsByCanonical = new Map<string, typeof ADMIN_ROUTE_SPECS[number][]>();
for (const spec of ADMIN_ROUTE_SPECS) {
  const key = canonical(spec.pattern);
  const list = specsByCanonical.get(key) ?? [];
  list.push(spec);
  specsByCanonical.set(key, list);
}

function specForMethod(canonicalPath: string, method: string) {
  return (specsByCanonical.get(canonicalPath) ?? []).find((spec) => {
    const exact = spec.defaults[method as RegistryMethod];
    return Boolean(exact ?? spec.defaults["*"]);
  });
}

describe("admin rate-limit registry", () => {
  it("discovers the admin route tree (sanity)", () => {
    expect(routeFiles.length).toBeGreaterThan(50);
  });

  it("every admin API route file is classified", () => {
    const missing = routeFiles
      .filter((r) => !specsByCanonical.has(r.canonical))
      .map((r) => r.pattern);
    expect(missing, `Unclassified admin routes:\n${missing.join("\n")}`).toEqual([]);
  });

  it("every exported admin method has an explicit policy", () => {
    const missing: string[] = [];
    for (const route of routeFiles) {
      if (!specsByCanonical.has(route.canonical)) continue;
      for (const method of route.methods) {
        if (!specForMethod(route.canonical, method)) missing.push(`${route.pattern} ${method}`);
      }
    }
    expect(missing, `Methods without an admin rate-limit policy:\n${missing.join("\n")}`).toEqual(
      []
    );
  });

  it("includes the rate-limit management API itself", () => {
    expect(routeKeyFromPath("/api/admin-rate-limits", "GET")).toBe("admin-rate-limits");
    expect(routeKeyFromPath("/api/admin-rate-limits", "POST")).toBe("admin-rate-limits");
    expect(routeKeyFromPath("/api/admin-rate-limits", "DELETE")).toBe("admin-rate-limits");
  });

  it("has no stale registry entries without a route file", () => {
    const onDisk = new Set(routeFiles.map((r) => r.canonical));
    const stale = ADMIN_ROUTE_SPECS.filter((s) => !onDisk.has(canonical(s.pattern))).map(
      (s) => s.pattern
    );
    expect(stale, `Registry entries with no admin route file:\n${stale.join("\n")}`).toEqual([]);
  });

  it("has no duplicate (key, method) definitions", () => {
    const seen = new Map<string, string>();
    const duplicates: string[] = [];
    for (const definition of SHARED_DEFINITIONS) {
      const id = `${definition.app}:${definition.key}:${definition.method}`;
      if (seen.has(id)) duplicates.push(`${id} (${seen.get(id)} + ${definition.pattern})`);
      else seen.set(id, definition.pattern);
    }
    expect(duplicates, `Duplicate rate-limit definitions:\n${duplicates.join("\n")}`).toEqual([]);
  });

  it("keeps every admin category inside the DB enum", () => {
    for (const definition of SHARED_DEFINITIONS.filter((d) => d.app === "admin")) {
      expect(ADMIN_POLICY_CATEGORIES, `${definition.key} (${definition.category})`).toContain(
        definition.category
      );
    }
  });

  it("keeps ADMIN_RATE_LIMITS a total map for every admin key", () => {
    const keys = new Set(SHARED_DEFINITIONS.filter((d) => d.app === "admin").map((d) => d.key));
    for (const key of keys) {
      expect(ADMIN_RATE_LIMITS[key as keyof typeof ADMIN_RATE_LIMITS], key).toBeDefined();
    }
    expect(Object.keys(ADMIN_RATE_LIMITS).length).toBeGreaterThan(40);
  });

  it("keeps ROUTE_DEFINITIONS aligned with the shared registry", () => {
    const shared = SHARED_DEFINITIONS.filter((d) => d.app === "admin");
    expect(ROUTE_DEFINITIONS).toHaveLength(shared.length);
    for (const definition of ROUTE_DEFINITIONS) {
      expect(findDefinition("admin", definition.key, definition.method)).not.toBeNull();
      expect(patternForKey(definition.key)).toBe(definition.pattern);
    }
  });

  it("does not resurrect the removed duplicate keys", () => {
    for (const dead of ["users-plan", "legal-versions", "auth", "gate"]) {
      expect(definitionsForKey("admin", dead)).toEqual([]);
      expect(routeKeyFromPath(`/api/${dead}`)).toBeUndefined();
    }
  });

  it("splits /api/users by method instead of duplicating the path", () => {
    expect(routeKeyFromPath("/api/users", "GET")).toBe("users");
    expect(routeKeyFromPath("/api/users", "PATCH")).toBe("users");
    expect(routeKeyFromPath("/api/users", "POST")).toBe("users-plan-grant");
    expect(methodsForKey("users")).toEqual(["GET", "PATCH"]);
    expect(methodsForKey("users-plan-grant")).toEqual(["POST"]);
  });

  it("maps nested param routes", () => {
    expect(routeKeyFromPath("/api/users/u1/purge", "POST")).toBe("users-purge");
    expect(routeKeyFromPath("/api/categories/c1/transfer", "POST")).toBe("categories-transfer");
    expect(routeKeyFromPath("/api/categories/c1/image", "POST")).toBe("categories-image");
    expect(routeKeyFromPath("/api/deals/d1", "GET")).toBe("deals-id");
    expect(routeKeyFromPath("/api/legal/d1/versions", "GET")).toBe("legal-id-versions");
    expect(routeKeyFromPath("/api/legal/versions/v1", "PATCH")).toBe("legal-versions-id");
    expect(routeKeyFromPath("/api/promotions/p1/decide", "POST")).toBe("promotions-id-decide");
  });

  it("returns undefined for unmapped routes", () => {
    expect(routeKeyFromPath("/api/unknown-route", "GET")).toBeUndefined();
    expect(routeKeyFromPath("/api/analytics?tab=events", "GET")).toBe("analytics");
  });

  it("is method-aware: GET and POST on the same path resolve to their own keys", () => {
    expect(matchRoute("admin", "/api/users", "GET")?.definition.key).toBe("users");
    expect(matchRoute("admin", "/api/users", "POST")?.definition.key).toBe("users-plan-grant");
    expect(matchRoute("admin", "/api/deals", "GET")?.definition.key).toBe("deals");
    expect(matchRoute("admin", "/api/deals/abc", "GET")?.definition.key).toBe("deals-id");
  });
});
