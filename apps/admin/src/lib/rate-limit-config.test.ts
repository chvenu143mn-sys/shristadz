import { describe, it, expect } from "vitest";
import { routeKeyFromPath, ADMIN_RATE_LIMITS, ROUTE_DEFINITIONS } from "./rate-limit-config";
import { ADMIN_READ, ADMIN_WRITE } from "./rate-limit";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Recursively find all route.ts files under the API directory.
 */
function findRouteFiles(dir: string, base: string = dir): string[] {
  const results: string[] = [];
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    const relPath = fullPath.slice(base.length).replace(/\\/g, "/");
    if (entry.isDirectory()) {
      results.push(...findRouteFiles(fullPath, base));
    } else if (entry.name === "route.ts") {
      // Skip the admin-rate-limits endpoint itself
      if (relPath.startsWith("/admin-rate-limits")) continue;
      results.push(relPath);
    }
  }
  return results;
}

describe("rate-limit-config", () => {
  describe("ADMIN_RATE_LIMITS registry", () => {
    it("defines limits for every known admin API route key", () => {
      const keys = Object.keys(ADMIN_RATE_LIMITS);
      expect(keys.length).toBeGreaterThan(20);
    });

    it("uses ADMIN_READ for read endpoints and ADMIN_WRITE for mutation endpoints", () => {
      expect(ADMIN_RATE_LIMITS["analytics"]).toEqual(ADMIN_READ);
      expect(ADMIN_RATE_LIMITS["audit-logs"]).toEqual(ADMIN_READ);
      expect(ADMIN_RATE_LIMITS["users"]).toEqual(ADMIN_WRITE);
      expect(ADMIN_RATE_LIMITS["me-change-password"]).toEqual(ADMIN_WRITE);
    });

    it("ADMIN_WRITE is tighter than ADMIN_READ", () => {
      expect(ADMIN_WRITE.limit).toBeLessThan(ADMIN_READ.limit);
    });
  });

  describe("ROUTE_DEFINITIONS", () => {
    it("has definitions for every key in ADMIN_RATE_LIMITS", () => {
      const definedKeys = new Set(ROUTE_DEFINITIONS.map((r) => r.key));
      for (const key of Object.keys(ADMIN_RATE_LIMITS)) {
        expect(definedKeys.has(key), `Route key "${key}" has no ROUTE_DEFINITIONS entry`).toBe(true);
      }
    });

    it("all ROUTE_DEFINITIONS keys exist in ADMIN_RATE_LIMITS", () => {
      for (const def of ROUTE_DEFINITIONS) {
        expect(ADMIN_RATE_LIMITS[def.key as keyof typeof ADMIN_RATE_LIMITS], `ROUTE_DEFINITIONS entry "${def.key}" has no ADMIN_RATE_LIMITS entry`).toBeDefined();
      }
    });
  });

  describe("routeKeyFromPath", () => {
    it("maps direct routes", () => {
      expect(routeKeyFromPath("/api/analytics")).toBe("analytics");
      expect(routeKeyFromPath("/api/users")).toBe("users");
      expect(routeKeyFromPath("/api/audit-logs")).toBe("audit-logs");
      expect(routeKeyFromPath("/api/maintenance")).toBe("maintenance");
      expect(routeKeyFromPath("/api/settings")).toBe("settings");
    });

    it("maps nested param routes", () => {
      expect(routeKeyFromPath("/api/users/u1/purge")).toBe("users-purge");
      expect(routeKeyFromPath("/api/categories/c1/transfer")).toBe("categories-transfer");
      expect(routeKeyFromPath("/api/categories/c1/image")).toBe("categories-image");
    });

    it("maps bulk sub-routes", () => {
      expect(routeKeyFromPath("/api/comments/bulk")).toBe("comments-bulk");
      expect(routeKeyFromPath("/api/deals/bulk")).toBe("deals-bulk");
      expect(routeKeyFromPath("/api/videos/bulk")).toBe("videos-bulk");
    });

    it("returns undefined for unmapped routes", () => {
      expect(routeKeyFromPath("/api/unknown-route")).toBeUndefined();
    });

    it("strips query strings naturally via URL pathname", () => {
      expect(routeKeyFromPath("/api/analytics?tab=events")).toBe("analytics");
    });

    // Tests for newly added route keys
    it("maps CMS routes", () => {
      expect(routeKeyFromPath("/api/cms")).toBe("cms");
      expect(routeKeyFromPath("/api/cms/abc-123")).toBe("cms-id");
    });

    it("maps health/detailed", () => {
      expect(routeKeyFromPath("/api/health/detailed")).toBe("health-detailed");
    });

    it("maps webhooks", () => {
      expect(routeKeyFromPath("/api/webhooks")).toBe("webhooks");
    });

    it("maps promotions/[id]/decide", () => {
      expect(routeKeyFromPath("/api/promotions/p1/decide")).toBe("promotions-id-decide");
    });

    it("maps legal/versions/[id]", () => {
      expect(routeKeyFromPath("/api/legal/versions/v1")).toBe("legal-versions-id");
    });

    it("maps legal/[id]/versions", () => {
      expect(routeKeyFromPath("/api/legal/d1/versions")).toBe("legal-id-versions");
    });
  });

  describe("coverage audit", () => {
    const apiDir = join(process.cwd(), "src", "app", "api");
    const routeFiles = findRouteFiles(apiDir);

    it("every route.ts file maps to a known route key", () => {
      const unmapped = routeFiles.filter((relPath) => {
        const apiRoute = relPath.replace(/\/route\.tsx?$/, "").replace(/\/\[(\w+)\]/g, "/$1");
        const pathname = "/api" + apiRoute;
        return routeKeyFromPath(pathname) === undefined;
      });
      expect(unmapped, `These routes have no rate-limit mapping:\n${unmapped.join("\n")}`).toEqual([]);
    });

    it("every route.ts file has a hardcoded default in ADMIN_RATE_LIMITS", () => {
      const withoutDefaults = routeFiles.filter((relPath) => {
        const apiRoute = relPath.replace(/\/route\.tsx?$/, "").replace(/\/\[(\w+)\]/g, "/$1");
        const pathname = "/api" + apiRoute;
        const routeKey = routeKeyFromPath(pathname);
        if (!routeKey) return false; // already caught by the previous test
        return !ADMIN_RATE_LIMITS[routeKey as keyof typeof ADMIN_RATE_LIMITS];
      });
      expect(withoutDefaults, `These mapped routes have no hardcoded default:\n${withoutDefaults.join("\n")}`).toEqual([]);
    });
  });
});
