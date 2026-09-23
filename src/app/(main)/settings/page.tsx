import { requireAuth } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { getSubscription, getRemainingVideoQuota, entitlementsFor } from "@/lib/entitlements";
import { SettingsClient } from "./SettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireAuth();
  const supabase = await createClient();

  const { data: blocks } = await supabase.rpc("get_my_blocked_users");
  const blockedCount = Array.isArray(blocks) ? blocks.length : 0;

  const [subscription, quota] = await Promise.all([
    getSubscription(user.id),
    getRemainingVideoQuota(user.id),
  ]);
  const entitlements = entitlementsFor(subscription);

  return (
    <SettingsClient
      me={{
        id: user.id,
        username: user.username,
        name: user.name,
        image: user.image,
      }}
      role={user.role}
      blockedCount={blockedCount}
      subscription={subscription}
      entitlements={entitlements}
      quota={quota}
    />
  );
}
