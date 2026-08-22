import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;

    const { id } = await params;
    const body = await request.json().catch(() => null);
    const targetId = typeof body?.targetId === "string" ? body.targetId.trim() : "";
    if (!targetId || targetId === id) {
      return NextResponse.json(
        { error: "Pick a different category to move the videos into" },
        { status: 400 }
      );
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
    if (!source) return NextResponse.json({ error: "Source category not found" }, { status: 404 });
    if (!target) return NextResponse.json({ error: "Target category not found" }, { status: 404 });

    const { count, error: countErr } = await admin
      .from("Video")
      .select("id", { count: "exact", head: true })
      .eq("categoryId", id);
    if (countErr) throw countErr;
    const moved = count ?? 0;
    if (moved === 0) {
      return NextResponse.json({ error: `${source.name} has no videos to move` }, { status: 400 });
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
    return NextResponse.json({ error: "Failed to transfer videos" }, { status: 500 });
  }
}
