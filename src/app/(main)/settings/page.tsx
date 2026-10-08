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

  const { data: blocks } = await supabase.rpc("get_my_blocked_users");
  const blockedCount = Array.isArray(blocks) ? blocks.length : 0;

  const subscription = await getSubscription(user.id);
  const quota = await getRemainingVideoQuota(user.id, subscription);

  const paths = await getAccountPaths(user.id);
  const capability = await hasCreatorCapability(user.id, paths.role);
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
