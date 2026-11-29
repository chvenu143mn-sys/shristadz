import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyTurnstileToken } from "@/lib/turnstile";
import type { Json } from "@/types/database.types";
import { consumeMany, ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { jsonError } from "@/lib/http";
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
    | "profile_visit"
    | "product_impression"
    | "coupon_copy";
  targetId: string;
  meta?: Record<string, unknown>;
  at: number;
};

export async function POST(request: NextRequest) {
  const ip = ipKey(request);
  const rlPromise = rateLimit({ key: `events:${ip}`, limit: 60, windowMs: 60_000 });

  const origin = request.headers.get("origin") ?? "";
  const referer = request.headers.get("referer") ?? "";
  const host = (request.headers.get("host") ?? "").split(":")[0];
  const isAllowed = (val: string) => {
    try {
      const u = new URL(val);
      const hostname = u.hostname.replace(/^www\./, "");
      return hostname === host || hostname === host.replace(/^www\./, "");
    } catch {
      return false;
    }
  };
  // SEC-024: an absent Origin/Referer used to score as "allowed", so a
  // non-browser client that simply omitted both headers walked straight past the
  // check. At least one must now be present AND be ours. Browsers always send
  // Origin on a POST, and the app sends Referrer-Policy:
  // strict-origin-when-cross-origin, so the legitimate beacon is unaffected.
  const originOk =
    (origin.length > 0 && isAllowed(origin)) || (referer.length > 0 && isAllowed(referer));

  const parsePromise = request.json().then(
    (value) => ({ ok: true as const, value }),
    () => ({ ok: false as const, value: undefined })
  );

  const rl = await rlPromise;
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);
  if (!originOk) return new NextResponse(null, { status: 403 });

  const parsed = await parsePromise;
  if (!parsed.ok) return jsonError("Invalid request body", 400, "BAD_REQUEST", { ok: false });
  const body: { events?: InteractionEvent[]; turnstileToken?: unknown } = parsed.value;
  if (
    !(await verifyTurnstileToken(
      typeof body.turnstileToken === "string" ? body.turnstileToken : null
    ))
  ) {
    return jsonError("Human check required", 403, "HUMAN_CHECK_REQUIRED", { ok: false });
  }

  const rawEvents = Array.isArray(body.events) ? body.events.slice(0, 30) : [];
  if (rawEvents.length === 0) return new NextResponse(null, { status: 204 });

  const { valid } = sanitizeEvents(rawEvents);
  if (valid.length === 0) return new NextResponse(null, { status: 204 });

  const { kept } = capViewProgress(valid, 10);
  if (kept.length === 0) return new NextResponse(null, { status: 204 });

  const candidateViewIds = extractViewIds(kept);
  // Money-relevant events (product_open / store_click) are throttled per
  // IP + product. They were previously unthrottled, which let a caller inflate
  // creator CTR, per-product clicks and the earnings ledger.
  // profile_visit: GUID target required, 4/min/IP/profile (reload loops).
  // product_impression: separate 30/min/IP/product budget  -  impressions can
  // never consume the commerce budget above.
  // coupon_copy: its own 10/min/IP/product budget.
  const [views, products, profiles, impressions, coupons] = await Promise.all([
    filterThrottledViews(candidateViewIds, ip, undefined, consumeMany),
    filterThrottledProductEvents(kept, ip, undefined, consumeMany),
    filterThrottledProfileVisits(kept, ip, undefined, consumeMany),
    filterThrottledImpressions(kept, ip, undefined, consumeMany),
    filterThrottledCouponCopies(kept, ip, undefined, consumeMany),
  ]);

  const allowedViews = new Set(views.allowed);
  const productKept = new Set(products.kept);
  const profileKept = new Set(profiles.kept);
  const impressionKept = new Set(impressions.kept);
  const couponKept = new Set(coupons.kept);
  const final3 = kept.filter(
    (e) =>
      (e.type !== "view" || allowedViews.has(e.targetId)) &&
      productKept.has(e) &&
      profileKept.has(e) &&
      impressionKept.has(e) &&
      couponKept.has(e)
  );
  if (final3.length === 0) return new NextResponse(null, { status: 204 });

  const viewIds = extractViewIds(final3);
  const source = sourceFromReferer(referer, host);
  const sourced = final3.map((e) =>
    e.meta && typeof e.meta === "object" && typeof e.meta.source === "string" && e.meta.source
      ? e
      : { ...e, meta: { ...(e.meta ?? {}), source } }
  );
  const rpcEvents = toRpcEvents(sourced);

  // Phase 1 security fix (P0): Resolve the viewer identity from a validated
  // server-side session, NOT from the request body. The old code used
  // createClient() (anon key + session JWT), which meant record_events_batch
  // was directly callable by anon/authenticated roles  -  bypassing this
  // route's validation, rate limiting, and origin checks.
  //
  // The trusted RPC record_events_batch_trusted accepts an explicit p_viewer_id
  // parameter. We pass the verified session user's ID (or NULL for anonymous
  // beacon requests). The RPC function itself cannot be called by anon or
  // authenticated  -  it is service_role-only, so no public caller can spoof
  // another user's identity by fabricating a parameter.
  const sessionSupabase = await createClient();
  let viewerId: string | null = null;
  try {
    const { data: { user } } = await sessionSupabase.auth.getUser();
    if (user) viewerId = user.id;
  } catch {
    // Unauthenticated beacon  -  viewerId remains null. Preserves the existing
    // anonymous analytics behavior (events inserted with viewer_id = NULL).
  }

  const admin = createAdminClient();

  const promises: Promise<{ name: string; error: unknown }>[] = [
    Promise.resolve(
      admin.rpc("record_events_batch_trusted", {
        p_events: rpcEvents as unknown as Json,
        // Null viewer = anonymous beacon; the function tolerates null via
        // coalesce(p_viewer_id, '')  -  verified against the live function body.
        p_viewer_id: viewerId as unknown as string,
      })
    ).then(
      (res) => ({ name: "record_events_batch_trusted", error: (res as { error?: unknown })?.error ?? null }),
      (err) => ({ name: "record_events_batch_trusted", error: err })
    ),
  ];

  if (viewIds.length > 0) {
    // increment_views_batch is service_role-only: exposing it to anon let
    // anyone inflate any video's viewCount directly via PostgREST, bypassing
    // this route's rate limit, origin check and per-video view throttle.
    promises.push(
      Promise.resolve(admin.rpc("increment_views_batch", { p_ids: viewIds })).then(
        (res) => ({ name: "increment_views_batch", error: (res as { error?: unknown })?.error ?? null }),
        (err) => ({ name: "increment_views_batch", error: err })
      )
    );
  }

  try {
    const settled = await Promise.all(promises);
    for (const { name, error } of settled) {
      // Fire-and-forget for the beacon sender (always 204 below), but loud in
      // server logs. A missing RPC once dropped every analytics event for two
      // days with no error surfaced anywhere.
      if (error) {
        console.error(
          "[events/batch] RPC failed:",
          name,
          error instanceof Error ? error.message : String((error as { message?: unknown })?.message ?? error)
        );
      }
    }
  } catch {
    // fire-and-forget: never surface errors to the beacon sender
  }

  return new NextResponse(null, { status: 204 });
}
