import { getSupabase } from "@/lib/supabase";

/**
 * Notification center client.
 *
 * Mirrors the web app's `GET /api/notifications` (cursor-paginated feed via
 * the `get_notifications_page` RPC) and `PATCH /api/notifications` (mark
 * read). Called directly through Supabase RPCs so the session token is used,
 * identical to the server-side path.
 */

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  route: string;
  createdAt: string;
}

export interface NotificationPage {
  notifications: NotificationItem[];
  nextCursor?: string;
}

async function currentUserId(): Promise<string> {
  const { data, error } = await getSupabase().auth.getUser();
  if (error || !data.user) throw new Error("not authenticated");
  return data.user.id;
}

export async function fetchNotificationsPage(
  cursor?: string,
  limit = 20
): Promise<NotificationPage> {
  const { data, error } = await getSupabase().rpc("get_notifications_page", {
    p_cursor_ts: cursor?.split("|")[0] ?? undefined,
    p_cursor_id: cursor?.split("|")[1] ?? undefined,
    p_limit: limit,
  });
  if (error) throw error;

  const page = data as { notifications?: NotificationItem[]; nextCursor?: string } | null;
  return {
    notifications: page?.notifications ?? [],
    nextCursor: page?.nextCursor,
  };
}

export async function markNotificationsRead(notificationIds: string[]): Promise<void> {
  if (notificationIds.length === 0) return;
  const userId = await currentUserId();
  const { error } = await getSupabase()
    .from("Notification")
    .update({ isRead: true })
    .eq("userId", userId)
    .in("id", notificationIds.slice(0, 50));
  if (error) throw error;
}

export async function markAllNotificationsRead(): Promise<void> {
  const userId = await currentUserId();
  const { error } = await getSupabase()
    .from("Notification")
    .update({ isRead: true })
    .eq("userId", userId)
    .eq("isRead", false);
  if (error) throw error;
}
