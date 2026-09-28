import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import {
  capViewProgress,
  extractViewIds,
  filterThrottledCouponCopies,
  filterThrottledImpressions,
  filterThrottledProductEvents,
  filterThrottledProfileVisits,
  filterThrottledViews,
  sanitizeEvents,
  toRpcEvents,
} from "@/lib/events-validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sourceFromReferer(referer: string, host: string): string {
  if (!referer) return "direct";
  try {
    const url = new URL(referer);
    const hostname = url.hostname.replace(/^www\./, "");
    if (hostname !== host && hostname !== host.replace(/^www\./, "")) return "external";
    const path = url.pathname;
    if (path.startsWith("/feed")) return "feed";
    if (path.startsWith("/search")) return "search";
    if (path.startsWith("/video/")) return "watch";
    if (path.startsWith("/u/") || path.startsWith("/creator")) return "profile";
    if (path.startsWith("/trending") || path.startsWith("/discover") || path.startsWith("/category")) return "discover";
    if (path === "/" || path === "") return "home";
    return "other";
  } catch {
    return "direct";
  }
}

type InteractionEvent = {
  type:
    | "view"
    | "like"
    | "save"
    | "share"
    | "comment"
    | "follow"
    | "progress"
    | "product_open"
    | "store_click"
    | "weekly_click"
    | "landing_view"
    | "profile_visit"
    | "product_impression"
    | "coupon_copy";
  targetId: string;
  meta?: Record<string, unknown>;
  at: number;
};

export async function POST(request: NextRequest) {
  const ip = ipKey(request);
  const rl = await rateLimit({ key: `events:${ip}`, limit: 60, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const origin = request.headers.get("origin") ?? "";
  const referer = request.headers.get("referer") ?? "";
  const host = (request.headers.get("host") ?? "").split(":")[0];
  const isAllowed = (val: string) => {
    if (!val) return true;
    try {
      const u = new URL(val);
      const hostname = u.hostname.replace(/^www\./, "");
      return hostname === host || hostname === host.replace(/^www\./, "");
    } catch {
      return false;
    }
  };
  if (!isAllowed(origin) && !isAllowed(referer)) {
    return new NextResponse(null, { status: 403 });
  }

  let body: { events?: InteractionEvent[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const rawEvents = Array.isArray(body.events) ? body.events.slice(0, 30) : [];
  if (rawEvents.length === 0) return new NextResponse(null, { status: 204 });

  const { valid } = sanitizeEvents(rawEvents);
  if (valid.length === 0) return new NextResponse(null, { status: 204 });

  const { kept } = capViewProgress(valid, 10);
  if (kept.length === 0) return new NextResponse(null, { status: 204 });

  const candidateViewIds = extractViewIds(kept);
  const { allowed } = await filterThrottledViews(candidateViewIds, ip);
  const allowedViews = new Set(allowed);
  const throttledViews = kept.filter((e) => e.type !== "view" || allowedViews.has(e.targetId));
  if (throttledViews.length === 0) return new NextResponse(null, { status: 204 });

  // Money-relevant events (product_open / store_click) are throttled per
  // IP + product. They were previously unthrottled, which let a caller inflate
  // creator CTR, per-product clicks and the earnings ledger.
  const { kept: finalEvents } = await filterThrottledProductEvents(throttledViews, ip);
  if (finalEvents.length === 0) return new NextResponse(null, { status: 204 });

  // profile_visit: GUID target required, 4/min/IP/profile (reload loops).
  const { kept: profileChecked } = await filterThrottledProfileVisits(finalEvents, ip);
  if (profileChecked.length === 0) return new NextResponse(null, { status: 204 });

  // product_impression: separate 30/min/IP/product budget — impressions can
  // never consume the commerce budget above.
  const { kept: final2 } = await filterThrottledImpressions(profileChecked, ip);
  if (final2.length === 0) return new NextResponse(null, { status: 204 });

  // coupon_copy: its own 10/min/IP/product budget.
  const { kept: final3 } = await filterThrottledCouponCopies(final2, ip);
  if (final3.length === 0) return new NextResponse(null, { status: 204 });

  const viewIds = extractViewIds(final3);
  const source = sourceFromReferer(referer, host);
  const sourced = final3.map((e) =>
    e.meta && typeof e.meta === "object" && typeof e.meta.source === "string" && e.meta.source
      ? e
      : { ...e, meta: { ...(e.meta ?? {}), source } }
  );
  const rpcEvents = toRpcEvents(sourced);

  const supabase = await createClient();

  const promises: Promise<unknown>[] = [
    Promise.resolve(supabase.rpc("record_events_batch", { p_events: rpcEvents })).then(() => {}),
  ];

  if (viewIds.length > 0) {
    // increment_views_batch is service_role-only: exposing it to anon let
    // anyone inflate any video's viewCount directly via PostgREST, bypassing
    // this route's rate limit, origin check and per-video view throttle.
    const admin = createAdminClient();
    promises.push(
      Promise.resolve(admin.rpc("increment_views_batch", { p_ids: viewIds })).then(() => {})
    );
  }

  try {
    await Promise.allSettled(promises);
  } catch {
    // fire-and-forget: never surface errors to the beacon sender
  }

  return new NextResponse(null, { status: 204 });
}
