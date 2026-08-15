import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { ActivityClient, type NotificationItem } from "./ActivityClient";

export const dynamic = "force-dynamic";

const KIND_MAP: Record<string, NotificationItem["kind"]> = {
  LIKE: "like",
  COMMENT: "comment",
  FOLLOW: "follow",
  MENTION: "mention",
  LEGAL: "legal",
  SYSTEM: "system",
};

function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const diff = Date.now() - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

export default async function ActivityPage() {
  const supabase = await createClient();
  const user = await getCurrentUser(supabase);
  let notifications: NotificationItem[] = [];

  if (user) {
    const { data, error } = await supabase.rpc("get_notifications_page", {
      p_user_id: user.id,
      p_cursor_ts: null,
      p_cursor_id: null,
      p_limit: 50,
    });
    if (!error) {
        notifications = ((data as { notifications: unknown[] } | null)?.notifications ?? []).map(
          (n: any) => ({
            id: n.id,
            kind: KIND_MAP[n.type] ?? "system",
            title: n.title,
            body: n.body ?? "",
            time: timeAgo(n.createdAt),
            isRead: !!n.isRead,
            href: KIND_MAP[n.type] === "legal" ? "/settings/legal" : undefined,
          })
        );
    }
  }

  return <ActivityClient notifications={notifications} />;
}
