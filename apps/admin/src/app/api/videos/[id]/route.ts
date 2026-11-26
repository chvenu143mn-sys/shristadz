import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { bunnyPlaybackReady } from "@/lib/bunny-readiness";
import { getBunnySignedAssetUrls } from "@/lib/bunny-signed-assets";
import { videoAfterFilter, videoBeforeFilter } from "@/lib/review-cursor";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AUDIT_LIMIT = 50;

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

/**
 * Full review payload for one video.
 *
 * Playback is signed server-side because the Stream pull zone enforces
 * directory tokens: the raw `videoUrl` stored at publish time 403s in a
 * browser. `bunnyPlaybackReady` is the same gate the transition routes use, so
 * the detail page can say "encoding still running" before an operator tries to
 * approve and gets a 409.
 *
 * `?queue=review` also returns the neighbouring queue ids (`prevId`/`nextId`),
 * which powers J/K navigation. The neighbours are computed with the same
 * keyset predicate the queue page pages with, so the ordering cannot drift
 * between the two surfaces and nothing is capped at a fixed number of rows.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id } = await params;
    if (!UUID_RE.test(id)) return adminError(request, "Video not found", 404);

    const { data: video, error } = await admin
      .from("Video")
      .select(
        `
        id, title, description, status, thumbnailUrl, videoUrl, createdAt, updatedAt,
        viewCount, likeCount, commentCount, shareCount, saveCount, duration, audience,
        contentType, concerns, skinTypes, priceBand, disclosure, rejectionReason,
        "riskScore", "moderationDecision", "moderationLabels", "moderationReasons", "moderatedAt",
        creator:User!Video_creatorId_fkey(
          id, name, username, image, role, plan, "planStatus", "accountStatus", "createdAt", "isAdmin"
        ),
        category:Category(name)
      `
      )
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!video) return adminError(request, "Video not found", 404);

    const creator = one((video as any).creator);
    const category = one((video as any).category);

    const [playback, readiness, reportsResult, auditResult, stats] = await Promise.all([
      getBunnySignedAssetUrls((video as any).videoUrl as string | null),
      bunnyPlaybackReady((video as any).videoUrl as string | null),
      admin
        .from("Report")
        .select(
          `
          id, reason, description, status, createdAt, reviewed_at,
          reporter:User!Report_reporterId_fkey(id, name, username, image)
        `
        )
        .eq("videoId", id)
        .order("createdAt", { ascending: false })
        .limit(25),
      admin
        .from("admin_audit_log")
        .select("id, action, before, after, created_at, admin_id")
        .eq("resource_type", "Video")
        .eq("resource_id", id)
        .order("created_at", { ascending: false })
        .limit(AUDIT_LIMIT),
      creator?.id
        ? Promise.all(
            (
              [
                ["total", null],
                ["published", "PUBLISHED"],
                ["removed", "REMOVED"],
                ["rejected", "REJECTED"],
                ["flagged", "FLAGGED"],
                ["pending", "PENDING"],
              ] as const
            ).map(async ([key, status]) => {
              let query = admin
                .from("Video")
                .select("id", { count: "exact", head: true })
                .eq("creatorId", creator.id);
              if (status) query = query.eq("status", status);
              const { count } = await query;
              return [key, count ?? 0] as const;
            })
          ).then((entries) => Object.fromEntries(entries) as Record<string, number>)
        : Promise.resolve({} as Record<string, number>),
    ]);

    const auditEntries = auditResult.data ?? [];
    const adminIds = [
      ...new Set(auditEntries.map((entry) => entry.admin_id).filter((value): value is string => Boolean(value))),
    ];
    const adminNames: Record<string, string> = {};
    if (adminIds.length > 0) {
      const { data: admins } = await admin.from("User").select("id, name, username").in("id", adminIds);
      for (const row of admins ?? []) {
        adminNames[(row as any).id] = (row as any).name || (row as any).username || "Admin";
      }
    }

    let queue: { prevId: string | null; nextId: string | null } | null = null;
    if (new URL(request.url).searchParams.get("queue") === "review") {
      queue = { prevId: null, nextId: null };
      const status = (video as any).status;
      const createdAt = (video as any).createdAt as string | null;
      const inQueue = status === "PENDING" || status === "FLAGGED";
      // A video outside the queue has no position in it, so both directions
      // stay disabled. The old payload shipped the first 500 ids and indexed
      // them, which answered -1 for an off-queue video and made "j" jump to
      // ids[0].
      if (inQueue && createdAt) {
        const cursor = {
          riskScore: typeof (video as any).riskScore === "number" ? (video as any).riskScore : 0,
          createdAt,
          id,
        };
        const [after, before] = await Promise.all([
          admin
            .from("Video")
            .select("id")
            .in("status", ["PENDING", "FLAGGED"])
            .or(videoAfterFilter(cursor))
            .order("riskScore", { ascending: false })
            .order("createdAt", { ascending: true })
            .order("id", { ascending: true })
            .limit(1),
          // Mirror ordering: the nearest predecessor is the first row when the
          // queue order is read backwards.
          admin
            .from("Video")
            .select("id")
            .in("status", ["PENDING", "FLAGGED"])
            .or(videoBeforeFilter(cursor))
            .order("riskScore", { ascending: true })
            .order("createdAt", { ascending: false })
            .order("id", { ascending: false })
            .limit(1),
        ]);
        queue = {
          prevId: ((before.data ?? [])[0] as { id: string } | undefined)?.id ?? null,
          nextId: ((after.data ?? [])[0] as { id: string } | undefined)?.id ?? null,
        };
      }
    }

    const rawThumbnail = (video as any).thumbnailUrl as string | null;
    const rawVideoUrl = (video as any).videoUrl as string | null;

    return NextResponse.json({
      video: {
        id: (video as any).id,
        title: (video as any).title,
        description: (video as any).description,
        status: (video as any).status,
        thumbnailUrl: playback?.thumbnailUrl ?? rawThumbnail,
        videoUrl: rawVideoUrl,
        createdAt: (video as any).createdAt,
        updatedAt: (video as any).updatedAt,
        viewCount: (video as any).viewCount ?? 0,
        likeCount: (video as any).likeCount ?? 0,
        commentCount: (video as any).commentCount ?? 0,
        shareCount: (video as any).shareCount ?? 0,
        saveCount: (video as any).saveCount ?? 0,
        duration: (video as any).duration,
        audience: (video as any).audience,
        contentType: (video as any).contentType,
        concerns: (video as any).concerns ?? [],
        skinTypes: (video as any).skinTypes ?? [],
        priceBand: (video as any).priceBand,
        disclosure: (video as any).disclosure,
        rejectionReason: (video as any).rejectionReason,
        riskScore: (video as any).riskScore ?? 0,
        moderationDecision: (video as any).moderationDecision,
        moderationLabels: (video as any).moderationLabels ?? [],
        moderationReasons: (video as any).moderationReasons ?? [],
        moderatedAt: (video as any).moderatedAt,
        category: category?.name ?? null,
      },
      creator: creator
        ? {
            id: creator.id,
            name: creator.name,
            username: creator.username,
            image: creator.image,
            role: creator.role,
            plan: creator.plan,
            planStatus: creator.planStatus,
            accountStatus: creator.accountStatus,
            createdAt: creator.createdAt,
            isAdmin: Boolean(creator.isAdmin),
          }
        : null,
      creatorStats: stats,
      playback: {
        hlsUrl: playback?.videoUrl ?? null,
        ready: readiness.ready,
        reason: readiness.reason ?? null,
      },
      reports: (reportsResult.data ?? []).map((report: any) => {
        const reporter = one(report.reporter);
        return {
          id: report.id,
          reason: report.reason,
          description: report.description ?? "",
          status: report.status,
          createdAt: report.createdAt,
          reporter: reporter?.name || reporter?.username || "Unknown",
        };
      }),
      audit: (auditResult.data ?? []).map((entry) => ({
        id: entry.id,
        action: entry.action,
        before: entry.before,
        after: entry.after,
        createdAt: entry.created_at,
        admin: entry.admin_id ? adminNames[entry.admin_id] ?? "Admin" : "System",
      })),
      queue,
    });
  } catch (error) {
    console.error("Admin video detail error:", error);
    return adminError(request, "Failed to load video", 500);
  }
}
