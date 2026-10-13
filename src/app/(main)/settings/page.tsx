import { getCurrentUser } from "@/lib/session";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSubscription, getRemainingVideoQuota, hasCreatorCapability } from "@/lib/entitlements";
import { getAccountPaths, brandState, creatorPathState } from "@/lib/account-paths";
import { SettingsClient } from "./SettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const supabase = await createClient();

  // Mutually independent reads: blocked-users, plan row and account paths.
  const [{ data: blocks }, subscription, paths] = await Promise.all([
    supabase.rpc("get_my_blocked_users"),
    getSubscription(user.id),
    getAccountPaths(user.id),
  ]);
  const blockedCount = Array.isArray(blocks) ? blocks.length : 0;

  const [quota, capability] = await Promise.all([
    getRemainingVideoQuota(user.id, subscription),
    hasCreatorCapability(user.id, paths.role),
  ]);
  const accountSection = {
    personal: { state: "ACTIVE", label: "Active" },
    creator: creatorPathState({ role: paths.role, capability, latestApplication: paths.creatorApplication }),
    brand: brandState(paths.role, paths.brandApplication, paths.brandProfileComplete),
  };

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
      quota={quota}
      accountSection={accountSection}
    />
  );
}
