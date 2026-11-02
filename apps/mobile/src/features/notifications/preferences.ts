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

/** Quiet hours (spec Part 10D) — backend RPCs, mirrors web settings. */
export interface QuietHoursState {
  enabled: boolean;
  timezone: string;
  startMinute: number;
  endMinute: number;
  days: number[];
  exemptTypes: string[];
}

export const QUIET_HOURS_DEFAULTS: QuietHoursState = {
  enabled: false,
  timezone: "UTC",
  startMinute: 1320,
  endMinute: 480,
  days: [0, 1, 2, 3, 4, 5, 6],
  exemptTypes: [],
};

export async function getQuietHours(): Promise<QuietHoursState> {
  const { data, error } = await getSupabase().rpc("get_my_quiet_hours");
  if (error) throw error;
  const d = (data as Partial<QuietHoursState> | null) ?? {};
  return {
    enabled: !!d.enabled,
    timezone: typeof d.timezone === "string" ? d.timezone : QUIET_HOURS_DEFAULTS.timezone,
    startMinute: Number.isInteger(d.startMinute) ? d.startMinute! : QUIET_HOURS_DEFAULTS.startMinute,
    endMinute: Number.isInteger(d.endMinute) ? d.endMinute! : QUIET_HOURS_DEFAULTS.endMinute,
    days: Array.isArray(d.days) ? d.days! : QUIET_HOURS_DEFAULTS.days,
    exemptTypes: Array.isArray(d.exemptTypes) ? d.exemptTypes! : QUIET_HOURS_DEFAULTS.exemptTypes,
  };
}

export async function setQuietHours(state: QuietHoursState): Promise<void> {
  const { error } = await getSupabase().rpc("set_my_quiet_hours", {
    p_enabled: state.enabled,
    p_timezone: state.timezone,
    p_start_minute: state.startMinute,
    p_end_minute: state.endMinute,
    p_days: state.days,
    p_exempt_types: state.exemptTypes,
  });
  if (error) throw error;
}
