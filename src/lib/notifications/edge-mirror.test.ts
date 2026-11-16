/**
 * Drift test for the Edge Function mirrors.
 *
 * `supabase/functions/send-push/` cannot import from `src/`: `tsconfig.json`
 * excludes it, and a Deno Edge Function deploys only its own directory, so the
 * Next.js `@/` alias does not resolve there. The sender therefore carries
 * mirrored copies of two modules:
 *
 *   supabase/functions/send-push/routes.ts          ← src/lib/notifications/routes.ts
 *   supabase/functions/send-push/delivery-states.ts ← src/lib/notifications/delivery-states.ts
 *
 * A silent divergence here is a real bug, not a style issue: the API would
 * record a delivery as retryable while the sender marked it terminal, or a
 * notification would deep-link to a different route than the one the app
 * validated. This test runs one shared fixture table through BOTH
 * implementations and fails on any disagreement.
 *
 * The mirrors are plain TypeScript with no Deno globals in the mirrored
 * functions, so they are imported directly here.
 */
import { describe, expect, it } from "vitest";

import { buildNotificationRoute as appBuildRoute } from "./routes";
import { buildNotificationRoute as edgeBuildRoute } from "../../../supabase/functions/send-push/routes";
import { isSafeInternalRoute } from "./routes";
import { ALLOWED_ROUTE_PREFIXES as appRoutePrefixes } from "./routes";
import {
  isAllowedRoute as edgeIsAllowedRoute,
  ALLOWED_ROUTE_PREFIXES as edgeRoutePrefixes,
} from "../../../supabase/functions/send-push/urls";
import { classifyProviderStatus as appClassify } from "./delivery-states";
import { classifyProviderStatus as edgeClassify } from "../../../supabase/functions/send-push/delivery-states";
import { NOTIFICATION_TYPES, getNotificationTypeSpec, normalizeNotificationType } from "./types";
import { ALLOWED_KEYS } from "../../app/api/push/preferences/route";
import {
  PREFERENCE_KEYS as edgePrefKeys,
  TYPE_PRIORITY as edgePriorityMap,
  normalizeType as edgeNormalizeType,
} from "../../../supabase/functions/send-push/types";

const ROUTE_CASES: Array<[string, Record<string, unknown> | null]> = [
  ["LIKE", { videoId: "v1" }],
  ["COMMENT", { videoId: "v2" }],
  ["REPLY", { videoId: "v3" }],
  ["MENTION", { videoId: "v4" }],
  ["MODERATION", { videoId: "v5" }],
  ["REPORT_UPDATE", { videoId: "v6" }],
  ["FOLLOW", { actorUsername: "venu" }],
  ["PRODUCT_UPDATE", { productId: "p1" }],
  ["PRICE_DROP", { productId: "p2" }],
  ["POLICY_UPDATE", { slug: "privacy" }],
  ["legal", { slug: "terms" }],
  ["SECURITY", {}],
  ["ACCOUNT_UPDATE", {}],
  ["SUBSCRIPTION", {}],
  ["BRAND_OPPORTUNITY", {}],
  ["CREATOR_UPDATE", {}],
  ["BROADCAST", { destination: "/video/v9" }],
  ["broadcast", { destination: "/u/venu" }],
  ["broadcast", { destination: "https://evil.com" }],
  ["BROADCAST", { destination: "/video-evil" }],
  ["SYSTEM", {}],
  ["SOMETHING_NEW", {}],
  // Missing-identifier fallbacks.
  ["LIKE", {}],
  ["FOLLOW", null],
  ["PRICE_DROP", { productId: "../../etc" }],
  ["FOLLOW", { actorUsername: "a/b" }],
  ["POLICY_UPDATE", {}],
];

describe("edge mirror: buildNotificationRoute", () => {
  it.each(ROUTE_CASES)("agrees for %s %j", (type, data) => {
    expect(edgeBuildRoute(type, data)).toBe(appBuildRoute(type, data));
  });

  it("emits only same-origin relative paths, never an absolute URL", () => {
    for (const [type, data] of ROUTE_CASES) {
      const route = edgeBuildRoute(type, data);
      expect(route.startsWith("/")).toBe(true);
      expect(route.startsWith("//")).toBe(false);
    }
  });
});

describe("edge mirror: route allowlisting", () => {
  const CANDIDATES = [
    "/video/v1",
    "/u/venu",
    "/activity",
    "/feed?product=p1",
    "/settings/billing",
    "/legal/privacy",
    "/alerts",
    "/video-evil",
    "/feedX",
    "//evil.com/video/1",
    "https://evil.com/video/1",
    "javascript:alert(1)",
    "/\\evil.com",
    "/video/../../etc",
    "",
    "/notifications",
  ];

  it.each(CANDIDATES)("agrees on %j", (candidate) => {
    expect(edgeIsAllowedRoute(candidate)).toBe(isSafeInternalRoute(candidate));
  });

  /**
   * The fixture table above is a DIFFERENTIAL test: it only proves the two
   * implementations agree on the 15 paths someone thought to list. It cannot
   * see the arrays themselves, so adding an entry to one allowlist and not the
   * other passes every fixture — the lists drift while the gate stays green.
   * (Verified: appending an edge-only prefix left all 132 notification tests
   * passing.) This closes that hole by comparing the arrays directly.
   */
  it("has an allowlist that is entry-for-entry identical to the app's", () => {
    expect([...edgeRoutePrefixes].sort()).toEqual([...appRoutePrefixes].sort());
  });
});

describe("edge mirror: classifyProviderStatus", () => {
  const STATUSES = [0, 200, 201, 400, 401, 403, 404, 410, 429, 500, 502, 503, 504];

  it.each(STATUSES)("agrees on status %i", (status) => {
    expect(edgeClassify(status)).toEqual(appClassify(status));
  });
});

describe("edge mirror: type policy (preferences + priority)", () => {
  // This pair is the reason the type tables were extracted out of index.ts.
  // They previously lived inline, where they could not be imported, and had
  // drifted: `platform_updates` was a live Settings toggle that NO type mapped
  // to, so turning it off changed nothing. `broadcast` is the highest-volume
  // production type and inherits that key.
  const RAW_TYPES = [
    "LIKE",
    "like",
    "  like  ",
    "COMMENT",
    "REPLY",
    "MENTION",
    "FOLLOW",
    "CREATOR_UPDATE",
    "PRODUCT_UPDATE",
    "PRICE_DROP",
    "SECURITY",
    "security",
    "ACCOUNT_UPDATE",
    "SUBSCRIPTION",
    "MODERATION",
    "REPORT_UPDATE",
    "BRAND_OPPORTUNITY",
    "BROADCAST",
    "broadcast",
    "legal",
    "LEGAL",
    "SYSTEM",
    "SOMETHING_NEW",
    "",
    "   ",
    null,
    undefined,
  ];

  it.each(RAW_TYPES.map((t) => [t]))("normalizes %j identically", (raw) => {
    expect(edgeNormalizeType(raw)).toBe(normalizeNotificationType(raw));
  });

  it("maps the same preference key for every registered type", () => {
    const mismatches: string[] = [];

    for (const spec of NOTIFICATION_TYPES) {
      const edgeKey = edgePrefKeys[spec.canonical] ?? null;
      if (edgeKey !== spec.preferenceKey) {
        mismatches.push(
          `${spec.canonical}: app=${spec.preferenceKey} edge=${edgeKey}`
        );
      }
    }

    expect(mismatches).toEqual([]);
  });

  it("assigns the same priority for every registered type", () => {
    const mismatches: string[] = [];

    for (const spec of NOTIFICATION_TYPES) {
      const edgePriority = edgePriorityMap[spec.canonical] ?? "normal";
      if (edgePriority !== spec.priority) {
        mismatches.push(
          `${spec.canonical}: app=${spec.priority} edge=${edgePriority}`
        );
      }
    }

    expect(mismatches).toEqual([]);
  });

  it("has no preference key that names an unregistered type", () => {
    // Catches a typo'd edge key (e.g. PRODUCTUPD) sitting there unmapped: it
    // would silently never match a notification and never be noticed.
    const known = new Set(NOTIFICATION_TYPES.map((s) => s.canonical));
    const orphans = Object.keys(edgePrefKeys).filter((k) => !known.has(k));
    expect(orphans).toEqual([]);
  });

  it("has no priority key that names an unregistered type", () => {
    // The mirror of the preference orphan check above. Without it, priority is
    // only ever asserted in the FORWARD direction (every registered type has a
    // key), so a typo'd extra key sits in the map forever, matching nothing.
    const known = new Set(NOTIFICATION_TYPES.map((s) => s.canonical));
    const orphans = Object.keys(edgePriorityMap).filter((k) => !known.has(k));
    expect(orphans).toEqual([]);
  });

  it("routes the highest-volume production type to a real toggle", () => {
    // Regression for the drift itself: broadcast/platform_updates is the
    // user-visible promise that was broken.
    expect(edgePrefKeys["BROADCAST"]).toBe("platform_updates");
    expect(getNotificationTypeSpec("broadcast").preferenceKey).toBe("platform_updates");
  });

  it("maps every sender preference key to a real Settings toggle (M12)", () => {
    // The API's ALLOWED_KEYS is the Settings UI surface. If a type's
    // preference key is not in it, flipping the Settings toggle has no
    // effect on that type — the exact silent-drift class that broke
    // "Platform updates".
    const allowed = new Set<string>(ALLOWED_KEYS);
    const unmapped = Object.values(edgePrefKeys).filter((k) => !allowed.has(k));
    expect(unmapped).toEqual([]);
  });
});
