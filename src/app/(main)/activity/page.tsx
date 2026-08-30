import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { ActivityClient, type NotificationItem, type NotificationKind } from "./ActivityClient";

export const dynamic = "force-dynamic";

const KIND_MAP: Record<string, NotificationKind> = {
  LIKE: "like",
  COMMENT: "comment",
  FOLLOW: "follow",
  MENTION: "mention",
  legal: "legal",
  LEGAL: "legal",
  POLICY_UPDATE: "legal",
  SECURITY: "system",
  broadcast: "system",
  PRODUCT_UPDATE: "system",
  PRICE_DROP: "system",
  CREATOR_UPDATE: "system",
  BRAND_OPPORTUNITY: "system",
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

function deepLink(type: string, data: Record<string, unknown> | null): string | undefined {
  const d = data ?? {};
  switch (type) {
    case "LIKE":
    case "COMMENT":
    case "MENTION":
      return typeof d.videoId === "string" && d.videoId ? `/video/${d.videoId}` : "/activity";
    case "FOLLOW":
      return typeof d.actorUsername === "string" && d.actorUsername
        ? `/u/${d.actorUsername}`
        : "/activity";
    case "PRODUCT_UPDATE":
    case "PRICE_DROP":
      return typeof d.productId === "string" && d.productId ? `/feed?product=${d.productId}` : "/activity";
    case "POLICY_UPDATE":
      return typeof d.slug === "string" && d.slug ? `/legal/${d.slug}` : "/settings/legal";
    case "legal":
      return "/settings/legal";
    case "broadcast":
      return typeof d.destination === "string" && d.destination ? d.destination : undefined;
    default:
      return undefined;
  }
}

export default async function ActivityPage() {
  const supabase = await createClient();
  const user = await getCurrentUser(supabase);
  let notifications: NotificationItem[] = [];

  if (user) {
    const { data, error } = await supabase.rpc("get_notifications_page", {
      p_cursor_ts: null,
      p_cursor_id: null,
      p_limit: 50,
    });
    if (!error) {
        notifications = ((data as { notifications: unknown[] } | null)?.notifications ?? []).map(
          (n: any) => {
            const type = String(n.type ?? "SYSTEM");
            return {
              id: n.id,
              kind: KIND_MAP[type] ?? "system",
              title: n.title,
              body: n.body ?? "",
              time: timeAgo(n.createdAt),
              isRead: !!n.isRead,
              href: deepLink(type, n.data ?? null),
            };
          }
        );
    }
  }

  return <ActivityClient notifications={notifications} />;
}
