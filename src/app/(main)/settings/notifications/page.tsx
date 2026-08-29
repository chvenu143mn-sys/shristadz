import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { redirect } from "next/navigation";
import { NotificationsSettingsClient } from "./NotificationsSettingsClient";

export const dynamic = "force-dynamic";

const DEFAULTS = {
  likes: true,
  comments: true,
  followers: true,
  mentions: true,
  product_updates: true,
  price_drops: false,
  creator_updates: true,
  brand_opportunities: false,
  platform_updates: true,
  security_alerts: true,
  legal_updates_push: true,
  marketing_email: false,
} as const;

export default async function NotificationsSettingsPage() {
  const user = await requireAuth();
  const supabase = await createClient();

  const [{ data: prefs }, { data: subs }] = await Promise.all([
    supabase.rpc("get_my_notification_preferences"),
    supabase.rpc("get_my_push_subscriptions"),
  ]);

  const merged = prefs?.[0] ? { ...DEFAULTS, ...prefs[0] } : DEFAULTS;

  return (
    <NotificationsSettingsClient
      user={user}
      preferences={merged}
      subscriptionCount={subs?.length ?? 0}
    />
  );
}
