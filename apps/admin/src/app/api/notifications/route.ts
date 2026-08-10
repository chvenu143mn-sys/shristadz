import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { normalizeText } from "@/lib/validate";

export async function GET(request: Request) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { data: notifications, error } = await admin
      .from("Notification")
      .select("id, type, title, body, isRead, createdAt")
      .order("createdAt", { ascending: false })
      .limit(20);
    if (error) throw error;

    const rows = (notifications ?? []).map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body ?? "",
      segment: n.type === "broadcast" ? "All users" : n.type,
      sent: n.createdAt ? new Date(n.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "",
      opens: 0,
    }));

    return NextResponse.json({ notifications: rows });
  } catch (error) {
    console.error("Admin notifications API error:", error);
    return NextResponse.json({ error: "Failed to fetch notifications" }, { status: 500 });
  }
}

const MAX_BROADCAST_RECIPIENTS = 5000;

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { title, body } = await request.json();
    const cleanTitle = typeof title === "string" ? normalizeText(title) : "";
    const cleanBody = typeof body === "string" ? normalizeText(body) : "";
    if (!cleanTitle || cleanTitle.length > 120) {
      return NextResponse.json({ error: "title is required (<=120 chars)" }, { status: 400 });
    }
    if (cleanBody.length > 500) {
      return NextResponse.json({ error: "body must be <=500 chars" }, { status: 400 });
    }

    const { data: userIds, error: userErr } = await admin.from("User").select("id");
    if (userErr) throw userErr;
    const ids = userIds?.map((u) => u.id) ?? [];
    if (ids.length === 0) return NextResponse.json({ ok: true, sent: 0 });
    if (ids.length > MAX_BROADCAST_RECIPIENTS) {
      return NextResponse.json(
        { error: `Broadcast limited to ${MAX_BROADCAST_RECIPIENTS} recipients per run` },
        { status: 400 }
      );
    }

    const chunkSize = 500;
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize);
      const { error } = await admin.from("Notification").insert(
        chunk.map((userId) => ({
          id: crypto.randomUUID(),
          userId,
          type: "broadcast",
          title: cleanTitle,
          body: cleanBody,
          isRead: false,
        }))
      );
      if (error) throw error;
    }

    await logAdminAction({
      action: "notification.broadcast",
      resourceType: "Notification",
      after: { title: cleanTitle, body: cleanBody, sent: ids.length },
      request,
    });

    return NextResponse.json({ ok: true, sent: ids.length });
  } catch (error) {
    console.error("Admin notification send error:", error);
    return NextResponse.json({ error: "Failed to send notification" }, { status: 500 });
  }
}
