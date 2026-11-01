import { getSupabase } from "@/lib/supabase";
import { NotificationPreferences } from "./types";

/**
 * Notification preferences for the mobile app.
 *
 * Mirrors the web app's `get_my_notification_preferences` /
 * `set_my_notification_preferences` RPCs. The source of truth lives
 * server-side; these calls read and update exactly that state.
 */

export async function getNotificationPreferences(): Promise<NotificationPreferences> {
  const { data, error } = await getSupabase().rpc("get_my_notification_preferences");
  if (error) throw error;
  return (data as NotificationPreferences) ?? {};
}

export async function setNotificationPreferences(prefs: NotificationPreferences): Promise<void> {
  const { error } = await getSupabase().rpc("set_my_notification_preferences", {
    p_prefs: prefs,
  });
  if (error) throw error;
}
