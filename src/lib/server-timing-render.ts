import "server-only";

import { headers } from "next/headers";
import { renderTiming as openScope, type TimingScope } from "./server-timing";

/**
 * Render-side entry point for per-request timings.
 *
 * Split out from `server-timing.ts` because it needs `next/headers`, which the
 * Edge runtime cannot import  -  `server-timing.ts` itself stays runtime-agnostic
 * so the Edge middleware can share the implementation.
 *
 * ENABLED BY THE INTERNAL HEADER ONLY. `x-gn-timing-on` is set by middleware
 * after it has checked the env opt-in AND the client's `x-gn-timing: 1`, so a
 * caller cannot reach this by sending headers directly.
 *
 * Returns null when timing is off, which is every normal request; call sites are
 * therefore `t?.mark(...)` and cost one `undefined` check.
 *
 * Safe to call from several modules in one request: they all read the same
 * `x-gn-rid`, so they all resolve to the same scope.
 */
export async function beginRenderTiming(): Promise<TimingScope | null> {
  const h = await headers();
  if (h.get("x-gn-timing-on") !== "1") return null;
  const rid = h.get("x-gn-rid");
  if (!rid) return null;
  return openScope(rid);
}

/**
 * Emit the completed report to the platform log. Vercel captures stdout into
 * runtime logs, and unlike a response header this is written when the render
 * finishes  -  so it survives response streaming and can be correlated with the
 * request id, which `x-gn-rid` also travels on.
 *
 * The payload contains phase NAMES and elapsed milliseconds only. No user id,
 * no email, no cookie, no header value, no URL, no response body  -  it is safe to
 * leave on in an environment that is not access-controlled by other means.
 */
export function reportRenderTiming(scope: TimingScope | null): void {
  if (!scope) return;
  console.log("GN_TIMING " + JSON.stringify(scope.report()));
}
