import { noindexMetadata } from "@/lib/seo";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { isMinorAccount } from "@/lib/minor-guard";
import { PrivacySettingsClient, type PrivacySettings } from "./PrivacySettingsClient";

export const dynamic = "force-dynamic";

const DEFAULTS: PrivacySettings = {
  isPrivateAccount: false,
  videoVisibility: "everyone",
  showLikedVideos: false,
  allowComments: true,
  saveWatchHistory: true,
};

export const metadata = noindexMetadata("Privacy settings");

export default async function PrivacySettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_privacy");

  if (error) {
    console.error("[settings/privacy] get_my_privacy failed:", error.message);
  }

  const isMinor = await isMinorAccount(supabase, user.id);

  const row = (error || !data ? DEFAULTS : data) as Record<string, unknown>;
  const privacy: PrivacySettings = {
    isPrivateAccount: typeof row.isPrivateAccount === "boolean" ? row.isPrivateAccount : DEFAULTS.isPrivateAccount,
    videoVisibility: row.videoVisibility === "followers" || row.videoVisibility === "only_me" ? row.videoVisibility : "everyone",
    showLikedVideos: typeof row.showLikedVideos === "boolean" ? row.showLikedVideos : DEFAULTS.showLikedVideos,
    allowComments: typeof row.allowComments === "boolean" ? row.allowComments : DEFAULTS.allowComments,
    saveWatchHistory: typeof row.saveWatchHistory === "boolean" ? row.saveWatchHistory : DEFAULTS.saveWatchHistory,
  };

  return <PrivacySettingsClient initial={privacy} isMinor={isMinor} />;
}
