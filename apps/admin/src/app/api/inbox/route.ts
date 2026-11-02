import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

const OPEN_STATUSES = ["OPEN", "ESCALATED"];

function shortDate(iso: string | null): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  return new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const [{ count: reportCount }, { count: flagCount }, { data: reports }, { data: videos }] =
      await Promise.all([
        admin
          .from("Report")
          .select("id", { count: "exact", head: true })
          .in("status", OPEN_STATUSES),
        admin
          .from("Video")
          .select("id", { count: "exact", head: true })
          .eq("status", "FLAGGED"),
        admin
          .from("Report")
          .select("id, reason, createdAt")
          .in("status", OPEN_STATUSES)
          .order("createdAt", { ascending: false })
          .limit(5),
        admin
          .from("Video")
          .select("id, title, createdAt")
          .eq("status", "FLAGGED")
          .order("createdAt", { ascending: false })
          .limit(5),
      ]);

    const items = [
      ...(reports ?? []).map((r) => ({
        kind: "report" as const,
        id: r.id,
        label: r.reason || "Report",
        date: shortDate(r.createdAt),
        createdAt: r.createdAt ?? "",
      })),
      ...(videos ?? []).map((v) => ({
        kind: "video" as const,
        id: v.id,
        label: v.title || "Untitled video",
        date: shortDate(v.createdAt),
        createdAt: v.createdAt ?? "",
      })),
    ]
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
      .slice(0, 8)
      .map(({ createdAt: _createdAt, ...item }) => item);

    const reportsTotal = reportCount ?? 0;
    const flaggedTotal = flagCount ?? 0;

    return NextResponse.json({
      counts: {
        reports: reportsTotal,
        flagged: flaggedTotal,
        total: reportsTotal + flaggedTotal,
      },
      items,
    });
  } catch (error) {
    console.error("Admin inbox API error:", error);
    return adminError(request, "Failed to fetch inbox", 500);
  }
}
