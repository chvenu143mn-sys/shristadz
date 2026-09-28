import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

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
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? searchParams.get("search") ?? "").trim().toLowerCase();
    const pageParam = parseInt(searchParams.get("page") ?? "1", 10);
    const limitParam = parseInt(searchParams.get("limit") ?? "50", 10);
    const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 100) : 50;

    const { data: events, error: eventsError } = await admin
      .from("interaction_events")
      .select("video_id, event_type, product_link_id, viewer_id, created_at")
      .order("created_at", { ascending: false })
      .limit(5000);

    if (eventsError) {
      const msg = String((eventsError as any).message ?? "");
      const code = (eventsError as any).code;
      if (code === "42P01" || msg.includes("does not exist")) {
        return NextResponse.json({ funnel: [], videos: [], total: 0, page, limit, totalPages: 0, totals: null });
      }
      throw eventsError;
    }

    const funnelMap = new Map<string, FunnelRow>();
    const totals = { views: 0, likes: 0, saves: 0, shares: 0, comments: 0, productOpens: 0, storeClicks: 0, impressions: 0, couponCopies: 0, follows: 0, total: 0 };

    for (const ev of (events as any[]) ?? []) {
      const vid = ev.video_id as string | null;
      if (!vid) continue;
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
      row.totalEvents += 1;
      totals.total += 1;
      switch (ev.event_type) {
        case "view":
          row.views += 1;
          totals.views += 1;
          break;
        case "like":
          row.likes += 1;
          totals.likes += 1;
          break;
        case "save":
          row.saves += 1;
          totals.saves += 1;
          break;
        case "share":
          row.shares += 1;
          totals.shares += 1;
          break;
        case "comment":
          row.comments += 1;
          totals.comments += 1;
          break;
        case "product_open":
          row.productOpens += 1;
          totals.productOpens += 1;
          break;
        case "store_click":
          row.storeClicks += 1;
          totals.storeClicks += 1;
          break;
        case "product_impression":
          row.impressions += 1;
          totals.impressions += 1;
          break;
        case "coupon_copy":
          row.couponCopies += 1;
          totals.couponCopies += 1;
          break;
        case "follow":
          row.follows += 1;
          totals.follows += 1;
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
        admin.from("watch_progress").select("video_id, pct").in("video_id", sliceIds).limit(5000),
      ]);

      for (const v of (videos as any[]) ?? []) {
        videoMap[v.id] = v;
      }

      const creatorIds = [...new Set((videos as any[] ?? []).map((v) => v.creatorId).filter(Boolean))];
      if (creatorIds.length > 0) {
        const { data: creators } = await admin.from("User").select("id, name, username, image").in("id", creatorIds);
        for (const c of (creators as any[]) ?? []) creatorMap[c.id] = c;
      }

      if (watchRows && !("code" in (watchRows as any) && (watchRows as any).code === "42P01")) {
        const acc: Record<string, { sum: number; count: number }> = {};
        for (const w of watchRows as any[]) {
          const vid = w.video_id;
          if (!vid) continue;
          if (!acc[vid]) acc[vid] = { sum: 0, count: 0 };
          acc[vid].sum += Number(w.pct ?? 0);
          acc[vid].count += 1;
        }
        for (const [vid, v] of Object.entries(acc)) {
          watchMap[vid] = { avgPct: v.count ? Math.round(v.sum / v.count) : 0, count: v.count };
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
        ctrLabel: r.impressions >= 10 ? `${r.ctr}%` : "—",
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
    return NextResponse.json({ error: "Failed to fetch intent funnel" }, { status: 500 });
  }
}
