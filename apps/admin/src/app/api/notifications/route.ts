import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { normalizeText } from "@/lib/validate";

const MAX_BROADCAST_RECIPIENTS = 5000;
const ALLOWED_ROUTES = [
  "/feed",
  "/discover",
  "/activity",
  "/profile",
  "/settings",
  "/legal",
  "/u/",
  "/video/",
  "/brand/",
  "/category/",
  "/creator/",
  "/search",
  "/trending",
];

function isAllowedUrl(url: string): boolean {
  try {
    const parsed = new URL(url, "https://www.getnayi.com");
    if (parsed.origin !== "https://www.getnayi.com") return false;
    return ALLOWED_ROUTES.some((r) => parsed.pathname.startsWith(r));
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("get_notification_broadcast_stats", { p_limit: 50 });
    if (error) throw error;

    const rows = ((data as Record<string, unknown>[]) ?? []).map((n: Record<string, unknown>) => ({
      id: n.notification_id as string,
      title: (n.title as string) ?? "",
      body: "",
      segment: "All users",
      sent: new Date(n.created_at as string).toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
      opens: Number(n.inapp_read ?? 0),
      audience: Number(n.audience ?? 0),
      pushSent: Number(n.push_sent ?? 0),
      pushOpened: Number(n.push_opened ?? 0),
      pushClicked: Number(n.push_clicked ?? 0),
      inAppRead: Number(n.inapp_read ?? 0),
    }));

    return NextResponse.json({ notifications: rows });
  } catch (error) {
    console.error("Admin notifications API error:", error);
    return NextResponse.json({ error: "Failed to fetch notifications" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const body = await request.json().catch(() => ({}));
    const { title, body: bodyText, audience = "all", destination = "", userIds = [], testUserId = null } = body;

    const cleanTitle = typeof title === "string" ? normalizeText(title) : "";
    const cleanBody = typeof bodyText === "string" ? normalizeText(bodyText) : "";
    if (!cleanTitle || cleanTitle.length > 120) {
      return NextResponse.json({ error: "title is required (<=120 chars)" }, { status: 400 });
    }
    if (cleanBody.length > 500) {
      return NextResponse.json({ error: "body must be <=500 chars" }, { status: 400 });
    }

    let dest: string | null = null;
    if (destination && typeof destination === "string") {
      const trimmed = destination.trim();
      if (trimmed && !isAllowedUrl(trimmed)) {
        return NextResponse.json({ error: "destination must be an allowed Getnayi path" }, { status: 400 });
      }
      dest = trimmed || null;
    }

    let ids: string[] = [];
    if (audience === "test" && testUserId && typeof testUserId === "string") {
      ids = [testUserId];
    } else if (audience === "specific" && Array.isArray(userIds)) {
      ids = (userIds as string[]).filter((id): id is string => typeof id === "string").slice(0, MAX_BROADCAST_RECIPIENTS);
    } else {
      const { data: allIds } = await admin.from("User").select("id").limit(MAX_BROADCAST_RECIPIENTS + 500);
      ids = (allIds ?? []).map((u) => u.id);
    }

    if (ids.length === 0) return NextResponse.json({ ok: true, sent: 0 });
    if (ids.length > MAX_BROADCAST_RECIPIENTS) {
      return NextResponse.json(
        { error: `Broadcast limited to ${MAX_BROADCAST_RECIPIENTS} recipients per run` },
        { status: 400 }
      );
    }

    const dataPayload = dest ? { destination: dest } : {};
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
          data: dataPayload,
        }))
      );
      if (error) throw error;
    }

    await logAdminAction({
      action: "notification.broadcast",
      resourceType: "Notification",
      after: { title: cleanTitle, body: cleanBody, sent: ids.length, audience, destination: dest },
      request,
    });

    return NextResponse.json({ ok: true, sent: ids.length });
  } catch (error) {
    console.error("Admin notification send error:", error);
    return NextResponse.json({ error: "Failed to send notification" }, { status: 500 });
  }
}
