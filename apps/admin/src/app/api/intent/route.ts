import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { clampInt, clampLimit } from "@/lib/validate";

type FunnelRow = {
  videoId: string;
  views: number;
  likes: number;
  saves: number;
  shares: number;
  comments: number;
  productOpens: number;
  storeClicks: number;
  impressions: number;
  couponCopies: number;
  follows: number;
  totalEvents: number;
  ctr: number;
  openRate: number;
};

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? searchParams.get("search") ?? "").trim().toLowerCase();
    const page = clampInt(searchParams.get("page"), 1);
    const limit = clampLimit(searchParams.get("limit"), 100, 50);

    // PERF-009: counters are aggregated in SQL (admin_funnel_events) rather than
    // downloading the 5,000 most-recent events and folding them in JS. This also
    // corrects `totals`, which was computed from that same truncation.
    const { data: eventCounts, error: eventsError } = await admin.rpc("admin_funnel_events");

    if (eventsError) {
      const msg = String((eventsError as any).message ?? "");
      const code = (eventsError as any).code;
      const missing =
        code === "42P01" ||
        code === "PGRST202" ||
        msg.includes("does not exist") ||
        msg.includes("Could not find the function");
      if (missing) {
        return NextResponse.json({ funnel: [], videos: [], total: 0, page, limit, totalPages: 0, totals: null });
      }
      throw eventsError;
    }

    const funnelMap = new Map<string, FunnelRow>();
    const totals = { views: 0, likes: 0, saves: 0, shares: 0, comments: 0, productOpens: 0, storeClicks: 0, impressions: 0, couponCopies: 0, follows: 0, total: 0 };

    for (const ev of ((eventCounts ?? []) as Array<{ video_id: string; event_type: string; event_count: number }>)) {
      const vid = ev.video_id as string | null;
      if (!vid) continue;
      const n = Number(ev.event_count ?? 0);
      if (n <= 0) continue;
      if (!funnelMap.has(vid)) {
        funnelMap.set(vid, {
          videoId: vid,
          views: 0,
          likes: 0,
          saves: 0,
          shares: 0,
          comments: 0,
          productOpens: 0,
          storeClicks: 0,
          impressions: 0,
          couponCopies: 0,
          follows: 0,
          totalEvents: 0,
          ctr: 0,
          openRate: 0,
        });
      }
      const row = funnelMap.get(vid)!;
      row.totalEvents += n;
      totals.total += n;
      switch (ev.event_type) {
        case "view":
          row.views += n;
          totals.views += n;
          break;
        case "like":
          row.likes += n;
          totals.likes += n;
          break;
        case "save":
          row.saves += n;
          totals.saves += n;
          break;
        case "share":
          row.shares += n;
          totals.shares += n;
          break;
        case "comment":
          row.comments += n;
          totals.comments += n;
          break;
        case "product_open":
          row.productOpens += n;
          totals.productOpens += n;
          break;
        case "store_click":
          row.storeClicks += n;
          totals.storeClicks += n;
          break;
        case "product_impression":
          row.impressions += n;
          totals.impressions += n;
          break;
        case "coupon_copy":
          row.couponCopies += n;
          totals.couponCopies += n;
          break;
        case "follow":
          row.follows += n;
          totals.follows += n;
          break;
        default:
          break;
      }
    }

    for (const row of funnelMap.values()) {
      // Universal definition: Product CTR = store clicks ÷ product impressions.
      row.ctr = row.impressions ? Math.round((row.storeClicks / row.impressions) * 1000) / 10 : 0;
      row.openRate = row.views ? Math.round((row.productOpens / row.views) * 1000) / 10 : 0;
    }

    let videoIds = [...funnelMap.keys()];
    let videoMap: Record<string, { id: string; title: string; thumbnailUrl: string | null; creatorId: string }> = {};
    let creatorMap: Record<string, { id: string; name: string | null; username: string; image: string | null }> = {};
    let watchMap: Record<string, { avgPct: number; count: number }> = {};

    if (videoIds.length > 0) {
      const sliceIds = videoIds.slice(0, 200);
      const [{ data: videos }, { data: watchRows }] = await Promise.all([
        admin
          .from("Video")
          .select("id, title, thumbnailUrl, creatorId")
          .in("id", sliceIds),
        admin.rpc("admin_watch_avg", { p_video_ids: sliceIds }),
      ]);

      for (const v of (videos as any[]) ?? []) {
        videoMap[v.id] = v;
      }

      const creatorIds = [...new Set((videos as any[] ?? []).map((v) => v.creatorId).filter(Boolean))];
      if (creatorIds.length > 0) {
        const { data: creators } = await admin.from("User").select("id, name, username, image").in("id", creatorIds);
        for (const c of (creators as any[]) ?? []) creatorMap[c.id] = c;
      }

      // PERF-009: avg watch percentage is computed in SQL (admin_watch_avg).
      if (watchRows) {
        for (const w of (watchRows ?? []) as Array<{
          video_id: string | null;
          avg_pct: number | null;
          watch_count: number | null;
        }>) {
          if (!w?.video_id) continue;
          watchMap[w.video_id] = {
            avgPct: Number(w.avg_pct ?? 0),
            count: Number(w.watch_count ?? 0),
          };
        }
      }
    }

    let rows = [...funnelMap.values()].map((r) => {
      const v = videoMap[r.videoId];
      const creator = v ? creatorMap[v.creatorId] : null;
      const watch = watchMap[r.videoId];
      return {
        videoId: r.videoId,
        id: r.videoId,
        title: v?.title ?? r.videoId.slice(0, 8) + "…",
        thumbnailUrl: v?.thumbnailUrl ?? null,
        creator: creator ? creator.name ?? creator.username : "Unknown",
        creatorId: v?.creatorId ?? null,
        creatorUsername: creator?.username ?? null,
        views: r.views,
        likes: r.likes,
        saves: r.saves,
        shares: r.shares,
        comments: r.comments,
        productOpens: r.productOpens,
        storeClicks: r.storeClicks,
        impressions: r.impressions,
        couponCopies: r.couponCopies,
        follows: r.follows,
        totalEvents: r.totalEvents,
        ctr: r.ctr,
        ctrLabel: r.impressions >= 10 ? `${r.ctr}%` : " - ",
        openRate: r.openRate,
        openRateLabel: `${r.openRate}%`,
        watchAvgPct: watch?.avgPct ?? 0,
        watchCount: watch?.count ?? 0,
      };
    });

    rows.sort((a, b) => b.views - a.views || b.totalEvents - a.totalEvents);

    if (q) {
      rows = rows.filter(
        (r) => r.title.toLowerCase().includes(q) || r.creator.toLowerCase().includes(q) || r.videoId.toLowerCase().includes(q)
      );
    }

    const total = rows.length;
    const totalPages = Math.ceil(total / limit);
    const offset = (page - 1) * limit;
    const paged = rows.slice(offset, offset + limit);

    return NextResponse.json({
      funnel: paged,
      videos: paged,
      total,
      page,
      limit,
      totalPages,
      totals: {
        ...totals,
        productCtr: totals.impressions >= 10 ? Math.round((totals.storeClicks / totals.impressions) * 1000) / 10 : 0,
        productCtrReady: totals.impressions >= 10,
        openRate: totals.views ? Math.round((totals.productOpens / totals.views) * 1000) / 10 : 0,
      },
    });
  } catch (error) {
    console.error("Admin intent API error:", error);
    return adminError(request, "Failed to fetch intent funnel", 500);
  }
}
