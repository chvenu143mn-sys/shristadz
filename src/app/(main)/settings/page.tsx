import { requireAuth } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";
import { SettingsClient } from "./SettingsClient";

export default async function SettingsPage() {
  const user = await requireAuth();
  const supabase = await createClient();

  const { data: blocks } = await supabase.rpc("get_my_blocked_users");
  const blockedCount = Array.isArray(blocks) ? blocks.length : 0;

  return (
    <SettingsClient
      me={{
        id: user.id,
        username: user.username,
        name: user.name,
        image: user.image,
      }}
      blockedCount={blockedCount}
    />
  );
}
