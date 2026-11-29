import { noindexMetadata } from "@/lib/seo";

import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { ActivityClient, type NotificationItem, type NotificationKind } from "./ActivityClient";
import { colors as C } from "@/design-system";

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
  CREATOR_UPDATE: "system",
  BRAND_OPPORTUNITY: "system",
  SYSTEM: "system",
  SUBSCRIPTION: "system",
  REPORT_UPDATE: "system",
  MODERATION: "system",
  ACCOUNT_UPDATE: "system",
};

function deepLink(type: string, data: Record<string, unknown> | null, actorUsername?: string | null): string | undefined {
  const d = data ?? {};
  switch (type) {
    case "LIKE":
    case "COMMENT":
    case "MENTION":
      return typeof d.videoId === "string" && d.videoId ? `/video/${d.videoId}` : "/activity";
    case "FOLLOW":
      return actorUsername ? `/u/${actorUsername}` : typeof d.actorId === "string" ? `/creator/${d.actorId}` : "/activity";
    case "PRODUCT_UPDATE":
      return typeof d.productId === "string" && d.productId ? `/product/${d.productId}` : "/activity";
    case "POLICY_UPDATE":
      return typeof d.slug === "string" && d.slug ? `/legal/${d.slug}` : "/settings/legal";
    case "legal":
      return "/settings/legal";
    case "SUBSCRIPTION":
      return "/settings/billing";
    case "MODERATION":
    case "REPORT_UPDATE":
      return typeof d.videoId === "string" && d.videoId ? `/video/${d.videoId}` : undefined;
    case "broadcast":
      return typeof d.destination === "string" && d.destination ? d.destination : undefined;
    default:
      return undefined;
  }
}

type RawNotification = {
  id: string;
  type: string;
  title?: string | null;
  body?: string | null;
  createdAt?: string | null;
  isRead?: boolean | null;
  data?: Record<string, unknown> | null;
  actor?: {
    id: string;
    username?: string | null;
    name?: string | null;
    image?: string | null;
    isVerified?: boolean | null;
  } | null;
  video?: {
    id: string;
    thumbnailUrl?: string | null;
  } | null;
};

export const metadata = noindexMetadata("Activity");

export default async function ActivityPage() {
  const supabase = await createClient();
  const user = await getCurrentUser(supabase);
  let notifications: NotificationItem[] = [];
  let nextCursor: string | undefined;

  if (user) {
    // Enriched feed first; fall back to the plain RPC on older deployments.
    const { data: enriched, error: enrichedError } = await supabase.rpc("get_notifications_feed", {
      p_cursor_ts: undefined,
      p_cursor_id: undefined,
      p_limit: 30,
    });
    const payload = (enriched as { notifications?: RawNotification[]; nextCursor?: string } | null) ?? null;
    const usable = !enrichedError && payload?.notifications;

    if (!usable) {
      const { data, error } = await supabase.rpc("get_notifications_page", {
        p_cursor_ts: undefined,
        p_cursor_id: undefined,
        p_limit: 30,
      });
      if (!error) {
        const raw = ((data as { notifications?: RawNotification[] } | null)?.notifications ?? []) as RawNotification[];
        notifications = raw.map(mapRow);
        nextCursor = (data as { nextCursor?: string } | null)?.nextCursor ?? undefined;
      }
    } else {
      notifications = payload!.notifications!.map(mapRow);
      nextCursor = payload!.nextCursor ?? undefined;
    }
  }

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 16px 48px", color: C.ink }}>
      <ActivityClient initial={notifications} initialNextCursor={nextCursor} userId={user?.id ?? null} />
    </div>
  );
}

function mapRow(n: RawNotification): NotificationItem {
  const type = String(n.type ?? "SYSTEM");
  const data = (n.data ?? null) as Record<string, unknown> | null;
  // Fall back to data fields when the enriched actor object is absent (plain RPC).
  const actor = n.actor
    ? {
        id: n.actor.id,
        username: n.actor.username ?? (typeof data?.actorUsername === "string" ? (data.actorUsername as string) : null),
        name: n.actor.name ?? (typeof data?.actorName === "string" ? (data.actorName as string) : null),
        image: n.actor.image ?? null,
        isVerified: !!n.actor.isVerified,
      }
    : typeof data?.actorId === "string"
      ? {
          id: data.actorId as string,
          username: typeof data.actorUsername === "string" ? (data.actorUsername as string) : null,
          name: typeof data.actorName === "string" ? (data.actorName as string) : null,
          image: null,
          isVerified: false,
        }
      : null;
  const video = n.video
    ? { id: n.video.id, thumbnailUrl: n.video.thumbnailUrl ?? null }
    : typeof data?.videoId === "string"
      ? { id: data.videoId as string, thumbnailUrl: null }
      : null;
  return {
    id: n.id,
    kind: KIND_MAP[type] ?? "system",
    title: n.title ?? "",
    body: n.body ?? undefined,
    createdAt: n.createdAt ?? "",
    isRead: !!n.isRead,
    href: deepLink(type, data, actor?.username),
    actor,
    video,
  };
}
