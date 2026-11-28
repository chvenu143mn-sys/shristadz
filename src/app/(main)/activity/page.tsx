import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { ActivityClient } from "./ActivityClient";
import { mapNotificationRow, type NotificationItem, type RawNotification } from "./notification";
import { colors as C } from "@/design-system";

export const dynamic = "force-dynamic";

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
        notifications = raw.map(mapNotificationRow);
        nextCursor = (data as { nextCursor?: string } | null)?.nextCursor ?? undefined;
      }
    } else {
      notifications = payload!.notifications!.map(mapNotificationRow);
      nextCursor = payload!.nextCursor ?? undefined;
    }
  }

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 16px 48px", color: C.ink }}>
      <ActivityClient initial={notifications} initialNextCursor={nextCursor} userId={user?.id ?? null} />
    </div>
  );
}
