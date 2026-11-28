export type NotificationKind = "like" | "comment" | "follow" | "mention" | "legal" | "system";

export type NotificationItem = {
  id: string;
  kind: NotificationKind;
  title: string;
  body?: string;
  createdAt: string;
  isRead: boolean;
  href?: string;
  actor?: {
    id: string;
    username?: string | null;
    name?: string | null;
    image?: string | null;
    isVerified?: boolean;
  } | null;
  video?: {
    id: string;
    thumbnailUrl?: string | null;
    title?: string | null;
  } | null;
};

export type NotificationDetail = NotificationItem & {
  type: string;
  route?: string | null;
  data?: Record<string, unknown> | null;
};

export type RawNotification = {
  id: string;
  type: string;
  title?: string | null;
  body?: string | null;
  createdAt?: string | null;
  isRead?: boolean | null;
  route?: string | null;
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
    title?: string | null;
  } | null;
};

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

export function notificationKind(type: string): NotificationKind {
  return KIND_MAP[type] ?? "system";
}

// The notification RPCs serialize "timestamp without time zone" columns with no
// offset ("2026-11-28T13:43:10.041"). Date parsing would read that as LOCAL
// time, so an IST viewer sees a UTC row as 5.5h in the future and timeAgo
// clamps it to "now". Normalize to an explicit UTC instant.
function normalizeTimestamp(value?: string | null): string {
  if (!value) return "";
  const trimmed = value.trim().replace(" ", "T");
  if (/(Z|[+-]\d\d:?\d\d)$/.test(trimmed)) return trimmed;
  return `${trimmed}Z`;
}

function internalPath(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return undefined;
  return value;
}

export function notificationDeepLink(
  type: string,
  data: Record<string, unknown> | null,
  actorUsername?: string | null
): string | undefined {
  const d = data ?? {};
  switch (type) {
    case "LIKE":
    case "COMMENT":
    case "MENTION":
      return internalPath(d.videoId ? `/video/${d.videoId}` : null);
    case "FOLLOW":
      return internalPath(actorUsername ? `/u/${actorUsername}` : d.actorId ? `/creator/${d.actorId}` : null);
    case "PRODUCT_UPDATE":
      return internalPath(d.productId ? `/product/${d.productId}` : null);
    case "POLICY_UPDATE":
      return internalPath(d.slug ? `/legal/${d.slug}` : "/settings/legal");
    case "legal":
      return "/settings/legal";
    case "SUBSCRIPTION":
      return "/settings/billing";
    case "SECURITY":
      return "/settings/security";
    case "ACCOUNT_UPDATE":
      return "/settings/account";
    case "CREATOR_UPDATE":
      return "/settings/creator";
    case "MODERATION":
    case "REPORT_UPDATE":
      return internalPath(d.videoId ? `/video/${d.videoId}` : "/settings");
    case "broadcast":
      return internalPath(d.destination);
    default:
      return undefined;
  }
}

export function notificationActionLabel(type: string, kind: NotificationKind): string {
  switch (type) {
    case "LIKE":
    case "COMMENT":
    case "MENTION":
      return "Watch video";
    case "FOLLOW":
      return "View profile";
    case "PRODUCT_UPDATE":
      return "View product";
    case "POLICY_UPDATE":
    case "legal":
      return "Open policy";
    case "SECURITY":
      return "Review security";
    case "ACCOUNT_UPDATE":
      return "Open account settings";
    case "SUBSCRIPTION":
      return "Manage plan";
    case "CREATOR_UPDATE":
      return "Open creator settings";
    default:
      return kind === "system" ? "Open" : "View details";
  }
}

function actorFromRow(n: RawNotification, data: Record<string, unknown> | null) {
  if (n.actor) {
    return {
      id: n.actor.id,
      username: n.actor.username ?? (typeof data?.actorUsername === "string" ? (data.actorUsername as string) : null),
      name: n.actor.name ?? (typeof data?.actorName === "string" ? (data.actorName as string) : null),
      image: n.actor.image ?? null,
      isVerified: !!n.actor.isVerified,
    };
  }
  if (typeof data?.actorId === "string") {
    return {
      id: data.actorId as string,
      username: typeof data.actorUsername === "string" ? (data.actorUsername as string) : null,
      name: typeof data.actorName === "string" ? (data.actorName as string) : null,
      image: null,
      isVerified: false,
    };
  }
  return null;
}

function videoFromRow(n: RawNotification, data: Record<string, unknown> | null) {
  if (n.video) {
    return {
      id: n.video.id,
      thumbnailUrl: n.video.thumbnailUrl ?? null,
      title: n.video.title ?? null,
    };
  }
  if (typeof data?.videoId === "string") {
    return { id: data.videoId as string, thumbnailUrl: null, title: null };
  }
  return null;
}

export function mapNotificationRow(n: RawNotification): NotificationItem {
  const type = String(n.type ?? "SYSTEM");
  const data = (n.data ?? null) as Record<string, unknown> | null;
  const actor = actorFromRow(n, data);
  const video = videoFromRow(n, data);
  return {
    id: n.id,
    kind: notificationKind(type),
    title: n.title ?? "",
    body: n.body ?? undefined,
    createdAt: normalizeTimestamp(n.createdAt),
    isRead: !!n.isRead,
    href: notificationDeepLink(type, data, actor?.username),
    actor,
    video,
  };
}

export function mapNotificationDetail(n: RawNotification): NotificationDetail {
  const type = String(n.type ?? "SYSTEM");
  const data = (n.data ?? null) as Record<string, unknown> | null;
  const actor = actorFromRow(n, data);
  const video = videoFromRow(n, data);
  const storedRoute = internalPath(n.route);
  return {
    id: n.id,
    kind: notificationKind(type),
    title: n.title ?? "",
    body: n.body ?? undefined,
    createdAt: normalizeTimestamp(n.createdAt),
    isRead: !!n.isRead,
    href: storedRoute ?? notificationDeepLink(type, data, actor?.username),
    actor,
    video,
    type,
    route: n.route ?? null,
    data,
  };
}
