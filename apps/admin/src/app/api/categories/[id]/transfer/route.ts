import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const { id } = await params;
    const body = await request.json().catch(() => null);
    const targetId = typeof body?.targetId === "string" ? body.targetId.trim() : "";
    if (!targetId || targetId === id) {
      return adminError(request, "Pick a different category to move the videos into", 400);
    }

    const admin = createAdminClient();
    const [sourceRes, targetRes] = await Promise.all([
      admin.from("Category").select("id, name").eq("id", id).maybeSingle(),
      admin.from("Category").select("id, name").eq("id", targetId).maybeSingle(),
    ]);
    if (sourceRes.error) throw sourceRes.error;
    if (targetRes.error) throw targetRes.error;
    const source = sourceRes.data;
    const target = targetRes.data;
    if (!source) return adminError(request, "Source category not found", 404);
    if (!target) return adminError(request, "Target category not found", 404);

    const { count, error: countErr } = await admin
      .from("Video")
      .select("id", { count: "exact", head: true })
      .eq("categoryId", id);
    if (countErr) throw countErr;
    const moved = count ?? 0;
    if (moved === 0) {
      return adminError(request, `${source.name} has no videos to move`, 400);
    }

    const { error: updateErr } = await admin
      .from("Video")
      .update({ categoryId: targetId })
      .eq("categoryId", id);
    if (updateErr) throw updateErr;

    await logAdminAction({
      action: "category.transfer_videos",
      resourceType: "Category",
      resourceId: id,
      before: { videoCount: moved, fromCategory: source.name },
      after: { toCategory: target.name },
      request,
    });

    return NextResponse.json({ ok: true, moved, targetName: target.name });
  } catch (error) {
    console.error("Admin category transfer error:", error);
    return adminError(request, "Failed to transfer videos", 500);
  }
}
