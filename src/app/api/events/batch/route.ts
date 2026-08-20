import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    | "store_click";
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

  const events = Array.isArray(body.events) ? body.events.slice(0, 100) : [];
  if (events.length === 0) return new NextResponse(null, { status: 204 });

  const supabase = await createClient();

  const viewIds = events
    .filter((e) => e.type === "view" && typeof e.targetId === "string" && e.targetId.length > 0)
    .map((e) => e.targetId);

  const progressRows = events
    .filter((e) => e.type === "progress" && typeof e.targetId === "string" && typeof e.meta?.pct === "number")
    .map((e) => ({ video_id: e.targetId, pct: Math.round(e.meta!.pct as number), at: e.at }));

  const interesting = events.filter((e) => e.type !== "progress" && e.type !== "view");

  const needsViewer = progressRows.length > 0 || interesting.length > 0;
  const { data: { user } } = needsViewer
    ? await supabase.auth.getUser()
    : { data: { user: null } };
  const viewerId = user?.id ?? null;

  const promises: Promise<unknown>[] = [];

  if (viewIds.length > 0) {
    promises.push(
      Promise.resolve(supabase.rpc("increment_views_batch", { p_ids: viewIds })).then(() => {})
    );
  }

  if (progressRows.length > 0) {
    console.log(
      JSON.stringify({
        scope: "batch-events",
        kind: "progress",
        viewerId,
        rows: progressRows,
      })
    );
  }

  if (interesting.length > 0) {
    console.log(
      JSON.stringify({
        scope: "batch-events",
        kind: "interactions",
        viewerId,
        count: interesting.length,
        events: interesting.map((e) => ({ type: e.type, targetId: e.targetId })),
      })
    );
  }

  try {
    await Promise.allSettled(promises);
  } catch {
    // fire-and-forget: never surface errors to the beacon sender
  }

  return new NextResponse(null, { status: 204 });
}
