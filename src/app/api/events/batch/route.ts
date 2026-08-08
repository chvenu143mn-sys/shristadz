import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "edge";
export const dynamic = "force-dynamic";

type InteractionEvent = {
  type: "view" | "like" | "save" | "share" | "comment" | "follow" | "progress";
  targetId: string;
  meta?: Record<string, unknown>;
  at: number;
};

export async function POST(request: NextRequest) {
  let body: { events?: InteractionEvent[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const events = Array.isArray(body.events) ? body.events.slice(0, 100) : [];
  if (events.length === 0) return new NextResponse(null, { status: 204 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const viewerId = user?.id ?? null;

  const viewIds = events
    .filter((e) => e.type === "view" && typeof e.targetId === "string" && e.targetId.length > 0)
    .map((e) => e.targetId);

  const progressRows = events
    .filter((e) => e.type === "progress" && typeof e.targetId === "string" && typeof e.meta?.pct === "number")
    .map((e) => ({ video_id: e.targetId, pct: Math.round(e.meta!.pct as number), at: e.at }));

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

  const interesting = events.filter((e) => e.type !== "progress" && e.type !== "view");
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
