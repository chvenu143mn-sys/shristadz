import { noindexMetadata } from "@/lib/seo";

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
  creator_updates: true,
  brand_opportunities: false,
  platform_updates: true,
  security_alerts: true,
  legal_updates_push: true,
} as const;

export const metadata = noindexMetadata("Notification settings");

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
