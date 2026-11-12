import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { clampInt, clampLimit, escapeIlike } from "@/lib/validate";

const EVENT_TYPES = new Set(["visit", "signup", "activated"]);

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() ?? searchParams.get("search")?.trim() ?? "";
    const eventTypeParam = searchParams.get("event_type")?.trim() ?? searchParams.get("eventType")?.trim() ?? "";
    const page = clampInt(searchParams.get("page"), 1);
    const limit = clampLimit(searchParams.get("limit"), 100, 50);
    const offset = (page - 1) * limit;

    let eventsQuery = admin
      .from("referral_events")
      .select("id, referrer_id, referred_id, ref_code, event_type, created_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (q) {
      const escaped = escapeIlike(q);
      eventsQuery = eventsQuery.or(`ref_code.ilike.%${escaped}%,referrer_id.ilike.%${escaped}%,referred_id.ilike.%${escaped}%`);
    }

    if (eventTypeParam && eventTypeParam !== "all") {
      const lower = eventTypeParam.toLowerCase();
      if (!EVENT_TYPES.has(lower)) {
        return adminError(request, "Invalid event_type", 400);
      }
      eventsQuery = eventsQuery.eq("event_type", lower);
    }

    const [
      { data: eventsData, count: eventsCount, error: eventsError },
      { count: visitCount },
      { count: signupCount },
      { count: activatedCount },
      { data: topUsers },
    ] = await Promise.all([
      eventsQuery,
      admin.from("referral_events").select("id", { count: "exact", head: true }).eq("event_type", "visit"),
      admin.from("referral_events").select("id", { count: "exact", head: true }).eq("event_type", "signup"),
      admin.from("referral_events").select("id", { count: "exact", head: true }).eq("event_type", "activated"),
      admin
        .from("User")
        .select("id, name, username, email, referralCode, referredBy, referralCount, createdAt")
        .not("referralCode", "is", null)
        .order("referralCount", { ascending: false })
        .limit(50),
    ]);

    if (eventsError) throw eventsError;

    const visits = visitCount ?? 0;
    const signups = signupCount ?? 0;
    const activated = activatedCount ?? 0;

    const visitToSignupRate = visits ? Math.round((signups / visits) * 1000) / 10 : 0;
    const signupToActivatedRate = signups ? Math.round((activated / signups) * 1000) / 10 : 0;
    const visitToActivatedRate = visits ? Math.round((activated / visits) * 1000) / 10 : 0;

    const events = (eventsData ?? []).map((r: any) => {
      const isSelfReferral = !!r.referred_id && r.referrer_id === r.referred_id;
      return {
        id: String(r.id),
        referrerId: r.referrer_id,
        referredId: r.referred_id ?? null,
        refCode: r.ref_code,
        eventType: r.event_type,
        event_type: r.event_type,
        createdAt: r.created_at,
        created_at: r.created_at,
        createdAtLabel: r.created_at
          ? new Date(r.created_at).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "",
        isSelfReferral,
        isFraud: isSelfReferral,
      };
    });

    const referrerIds = [...new Set(events.map((e: any) => e.referrerId).filter(Boolean))];
    const referredIds = [...new Set(events.map((e: any) => e.referredId).filter(Boolean))];
    const allIds = [...new Set([...referrerIds, ...referredIds])];
    let userMap: Record<string, { id: string; name: string | null; username: string; email: string | null; image: string | null }> = {};
    if (allIds.length > 0) {
      const { data: users } = await admin.from("User").select("id, name, username, email, image").in("id", allIds.slice(0, 100));
      for (const u of users ?? []) {
        userMap[(u as any).id] = u as any;
      }
    }

    const enrichedEvents = events.map((e: any) => ({
      ...e,
      referrer: userMap[e.referrerId] ? { id: userMap[e.referrerId].id, name: userMap[e.referrerId].name ?? userMap[e.referrerId].username, username: userMap[e.referrerId].username, label: userMap[e.referrerId].name ?? userMap[e.referrerId].username } : null,
      referred: e.referredId && userMap[e.referredId] ? { id: userMap[e.referredId].id, name: userMap[e.referredId].name ?? userMap[e.referredId].username, username: userMap[e.referredId].username, label: userMap[e.referredId].name ?? userMap[e.referredId].username } : null,
    }));

    const selfReferralEvents = enrichedEvents.filter((e: any) => e.isSelfReferral);

    const users = (topUsers ?? []).map((u: any) => {
      const isSelfReferred = !!u.referredBy && u.referredBy === u.id;
      return {
        id: u.id,
        name: u.name ?? u.username,
        username: u.username,
        handle: `@${u.username}`,
        email: u.email,
        referralCode: u.referralCode,
        referredBy: u.referredBy ?? null,
        referralCount: u.referralCount ?? 0,
        createdAt: u.createdAt,
        createdAtLabel: u.createdAt
          ? new Date(u.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
          : "",
        isSelfReferred,
        isFraud: isSelfReferred,
      };
    });

    const selfReferralUsers = users.filter((u: any) => u.isSelfReferred);

    const fraud = {
      selfReferralCount: selfReferralEvents.length,
      selfReferralEvents,
      selfReferralUsers,
      totalSelfReferrals: selfReferralEvents.length + selfReferralUsers.length,
      hasFraud: selfReferralEvents.length > 0 || selfReferralUsers.length > 0,
    };

    const funnel = {
      visits,
      signups,
      activated,
      visitToSignupRate,
      signupToActivatedRate,
      visitToActivatedRate,
      visitToSignupLabel: `${visitToSignupRate}%`,
      signupToActivatedLabel: `${signupToActivatedRate}%`,
      total: visits + signups + activated,
    };

    return NextResponse.json({
      events: enrichedEvents,
      referral_events: enrichedEvents,
      total: eventsCount ?? enrichedEvents.length,
      page,
      limit,
      totalPages: Math.ceil((eventsCount ?? 0) / limit),
      funnel,
      users,
      referralUsers: users,
      fraud,
      counts: { visits, signups, activated },
    });
  } catch (error) {
    console.error("Admin referrals API error:", error);
    return adminError(request, "Failed to fetch referrals", 500);
  }
}
