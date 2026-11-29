import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { normalizeText } from "@/lib/validate";

const MAX_BROADCAST_RECIPIENTS = 100000;
const BROADCAST_CONFIRM_PHRASE = "SEND TO ALL";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_ROUTES = [
  "/feed",
  "/discover",
  "/activity",
  "/alerts",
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
  "/offline",
  "/upload",
  "/saved",
  "/onboarding",
];

function isAllowedUrl(url: string): boolean {
  try {
    const parsed = new URL(url, "https://www.getnayi.com");
    if (parsed.origin !== "https://www.getnayi.com" && parsed.origin !== "https://getnayi.com") return false;
    if (parsed.pathname === "/") return true;
    return ALLOWED_ROUTES.some((r) => parsed.pathname.startsWith(r));
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("get_notification_broadcast_stats", { p_limit: 50 });
    if (error) throw error;

    const rows = ((data as Record<string, unknown>[]) ?? []).map((n: Record<string, unknown>) => ({
      id: n.notification_id as string,
      title: (n.title as string) ?? "",
      body: typeof n.body === "string" ? n.body : "",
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
    return adminError(request, "Failed to fetch notifications", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const body = await request.json().catch(() => ({}));
    const { title, body: bodyText, audience = "all", destination = "", userIds = [], testUserId = null, confirm = "" } = body;
    const rawKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";
    const idempotencyKey = rawKey && UUID_RE.test(rawKey) ? rawKey : null;

    // A whole-user-table broadcast must be typed out. One mis-click used to fan
    // a notification out to every account; the phrase is the deliberate act,
    // and the server enforces it so a direct API call cannot skip it either.
    if (audience === "all" && String(confirm).trim() !== BROADCAST_CONFIRM_PHRASE) {
      return adminError(request, `Type "${BROADCAST_CONFIRM_PHRASE}" to confirm a broadcast to every user`, 400);
    }

    const cleanTitle = typeof title === "string" ? normalizeText(title) : "";
    const cleanBody = typeof bodyText === "string" ? normalizeText(bodyText) : "";
    if (!cleanTitle || cleanTitle.length > 120) {
      return adminError(request, "title is required (<=120 chars)", 400);
    }
    if (cleanBody.length > 500) {
      return adminError(request, "body must be <=500 chars", 400);
    }

    let dest: string | null = null;
    if (destination && typeof destination === "string") {
      const trimmed = destination.trim();
      if (trimmed && !isAllowedUrl(trimmed)) {
        return adminError(request, "destination must be an allowed Getnayi path", 400);
      }
      dest = trimmed || null;
    }

    let ids: string[] = [];
    if (audience === "test") {
      const requested = typeof testUserId === "string" ? testUserId.trim() : "";
      if (requested && !UUID_RE.test(requested)) {
        return adminError(request, "Test user ID must be a valid UUID", 400);
      }
      ids = [requested || auth.user.id];
    } else if (audience === "specific" && Array.isArray(userIds)) {
      ids = [...new Set((userIds as string[]).filter((id): id is string => typeof id === "string"))].slice(0, MAX_BROADCAST_RECIPIENTS);
    } else {
      const pageSize = 1000;
      const { count: totalUsers } = await admin
        .from("User")
        .select("id", { count: "exact", head: true })
        .not("accountStatus", "in", "(SUSPENDED,DELETED,DELETION_PENDING)");
      if ((totalUsers ?? 0) > MAX_BROADCAST_RECIPIENTS) {
        return adminError(request, `Broadcast limited to ${MAX_BROADCAST_RECIPIENTS} recipients per run`, 400);
      }
      const allIds: string[] = [];
      for (let from = 0; ; from += pageSize) {
        const { data: page, error: pageError } = await admin
          .from("User")
          .select("id")
          .not("accountStatus", "in", "(SUSPENDED,DELETED,DELETION_PENDING)")
          .order("id", { ascending: true })
          .range(from, from + pageSize - 1);
        if (pageError) throw pageError;
        allIds.push(...(page ?? []).map((u) => u.id));
        if (!page || page.length < pageSize) break;
      }
      ids = [...new Set(allIds)];
    }

    if (ids.length === 0) return NextResponse.json({ ok: true, sent: 0 });
    if (ids.length > MAX_BROADCAST_RECIPIENTS) {
      return adminError(request, `Broadcast limited to ${MAX_BROADCAST_RECIPIENTS} recipients per run`, 400);
    }

    const batchId = idempotencyKey ?? crypto.randomUUID();
    // Idempotent retry: a repeated POST with the same idempotencyKey must not
    // double-send. The key is stored on every row; a prior batch short-circuits.
    if (idempotencyKey) {
      try {
        const { count } = await admin
          .from("Notification")
          .select("id", { count: "exact", head: true })
          .eq("data->>batchId", batchId)
          .limit(1);
        if ((count ?? 0) > 0) {
          return NextResponse.json({ ok: true, sent: 0, duplicate: true, batchId });
        }
      } catch (lookupErr) {
        console.error("[admin/notifications] idempotency lookup failed, proceeding", lookupErr);
      }
    }
    const dataPayload = dest ? { destination: dest, batchId } : { batchId };
    const chunkSize = 500;
    let sent = 0;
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
      if (error) {
        // Chunked inserts cannot roll back earlier chunks without a server
        // transaction. Report the partial state honestly so the operator can
        // decide (retry with the same idempotencyKey is safe for the missing
        // tail only if earlier rows are excluded  -  see response.batchId).
        console.error("[admin/notifications] chunk insert failed", { batchId, sent, error: error.message });
        await logAdminAction({
          action: "notification.broadcast_partial",
          resourceType: "Notification",
          after: { title: cleanTitle, sent, attempted: ids.length, audience, batchId },
          request,
        }).catch(() => {});
        return NextResponse.json(
          { error: "Broadcast partially sent", sent, attempted: ids.length, batchId },
          { status: 500 }
        );
      }
      sent += chunk.length;
    }

    await logAdminAction({
      action: "notification.broadcast",
      resourceType: "Notification",
      after: { title: cleanTitle, body: cleanBody, sent: ids.length, audience, destination: dest, batchId },
      request,
    });

    return NextResponse.json({ ok: true, sent: ids.length, batchId });
  } catch (error) {
    console.error("Admin notification send error:", error);
    return adminError(request, "Failed to send notification", 500);
  }
}
