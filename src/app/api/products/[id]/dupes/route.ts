import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, sharedCacheHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import type { Database } from "@/types/database.types";

const CACHE = sharedCacheHeaders({ ttlSeconds: 120, swrSeconds: 300, varyCookie: true });

function parsePrice(value: unknown): number | null {
  if (value == null) return null;
  const n = parseFloat(String(value).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const [limit, supabase, { id }] = await Promise.all([
      rateLimit({ key: `dupes:ip:${ipKey(request)}`, limit: 60, windowMs: 60_000 }),
      createClient(),
      params,
    ]);
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

    if (!id || id.length > 64) {
      return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
    }

    const { data: current, error: curErr } = await supabase
      .from("ProductLink")
      .select("id, price, videoId")
      .eq("id", id)
      .maybeSingle();

    if (curErr) {
      console.error("dupes current error:", curErr);
      return NextResponse.json({ error: "Failed to load product" }, { status: 500 });
    }
    if (!current) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const currentPrice = parsePrice(current.price);
    if (currentPrice == null) {
      return applyHeaders(NextResponse.json({ dupes: [], meta: { currentPrice: null } }), CACHE);
    }

    let categoryId: string | null = null;
    if (current.videoId) {
      const { data: vid } = await supabase.from("Video").select("categoryId").eq("id", current.videoId).maybeSingle();
      categoryId = (vid as { categoryId?: string } | null)?.categoryId ?? null;
    }

    const { data: candidates, error: candErr } = await supabase
      .from("ProductLink")
      .select("id, title, price, imageUrl, videoId, Video!inner(categoryId, status)")
      .neq("id", id)
      .not("price", "is", null)
      .eq("Video.status", "PUBLISHED")
      .limit(60);

    if (candErr) {
      console.error("dupes candidates error:", candErr);
      return NextResponse.json({ error: "Failed to load dupes" }, { status: 500 });
    }

    // Filter: enforce video_visibility_ok on the base video (the video that owns
    // the product the user requested). This prevents leaking sibling products
    // from followers-only / private-account videos.
    if (current.videoId) {
      const { data: baseVideo } = await supabase
        .from("Video")
        .select("*")
        .eq("id", current.videoId)
        .maybeSingle();
      if (!baseVideo) {
        return NextResponse.json({ error: "Product not found" }, { status: 404 });
      }
      const { data: baseVisible } = await supabase.rpc("video_visibility_ok", {
        p_video: baseVideo,
        p_viewer_id: null as unknown as string,
      });
      if (!baseVisible) {
        return NextResponse.json({ error: "Product not found" }, { status: 404 });
      }
    }

    // Filter: also enforce video_visibility_ok on each candidate video so that
    // dupes from non-visible videos are never returned, even if Video.status is
    // PUBLISHED (which does not imply the viewer can see it).
    //
    // The candidate Video rows are fetched in ONE batched .in() query (same
    // columns the previous per-row select read), and the per-video visibility
    // RPCs are issued with bounded concurrency. Candidate order is preserved by
    // rebuilding visibleCandidates from the original array, never from the
    // completion order of the RPCs.
    const candList = candidates ?? [];
    const candVideoIds = [...new Set(candList.map((r) => r.videoId).filter((v): v is string => !!v))];

    const videoRowsById = new Map<string, Record<string, unknown>>();
    if (candVideoIds.length > 0) {
      const { data: videoRows } = await supabase
        .from("Video")
        .select("id, status, deletedAt, creatorId, audience")
        .in("id", candVideoIds);
      for (const row of (videoRows ?? []) as Array<Record<string, unknown>>) {
        videoRowsById.set(String(row.id), row);
      }
    }

    const visibleVideoIds = new Set<string>();
    const VISIBILITY_CONCURRENCY = 10;
    for (let i = 0; i < candVideoIds.length; i += VISIBILITY_CONCURRENCY) {
      const batch = candVideoIds.slice(i, i + VISIBILITY_CONCURRENCY);
      const verdicts = await Promise.all(
        batch.map(async (vidId) => {
          const vidRow = videoRowsById.get(vidId);
          if (!vidRow) return null;
          // The candidate rows carry exactly the Video fields the function reads
          // (status, deletedAt, creatorId, audience  -  verified against the live
          // function body), so they behave identically to full rows here.
          // `audience` is selected deliberately: omitting it would null it, and
          // coalesce(null, 'everyone') would treat followers-only videos as
          // public in this path.
          const { data: vVisible } = await supabase.rpc("video_visibility_ok", {
            p_video: vidRow as unknown as Database["public"]["Tables"]["Video"]["Row"],
            p_viewer_id: null as unknown as string,
          });
          return vVisible ? vidId : null;
        }),
      );
      for (const vidId of verdicts) {
        if (vidId) visibleVideoIds.add(vidId);
      }
    }

    const visibleCandidates = candList.filter((r) => !!r.videoId && visibleVideoIds.has(r.videoId));

    const rows = visibleCandidates as unknown as Array<{
      id: string;
      title: string;
      price: string | null;
      imageUrl: string | null;
      videoId: string;
      Video: { categoryId: string; status: string } | { categoryId: string; status: string }[] | null;
    }>;

    const getVideoCategory = (v: { categoryId: string; status: string } | { categoryId: string; status: string }[] | null | undefined): string | null => {
      if (!v) return null;
      if (Array.isArray(v)) return v[0]?.categoryId ?? null;
      return v.categoryId ?? null;
    };

    let filtered = rows.filter((r) => {
      const p = parsePrice(r.price);
      return p != null && p < currentPrice;
    });

    if (categoryId) {
      const sameCat = filtered.filter((r) => getVideoCategory(r.Video) === categoryId);
      if (sameCat.length > 0) filtered = sameCat;
    }

    filtered.sort((a, b) => (parsePrice(a.price) ?? 0) - (parsePrice(b.price) ?? 0));

    const dupes = filtered.slice(0, 6).map((r) => ({
      id: r.id,
      title: r.title,
      price: String(r.price ?? ""),
      imageUrl: r.imageUrl ?? null,
    }));

    return applyHeaders(NextResponse.json({ dupes, meta: { currentPrice: String(currentPrice) } }), CACHE);
  } catch (error) {
    console.error("dupes API error:", error);
    return NextResponse.json({ error: "Failed to load dupes" }, { status: 500 });
  }
}
