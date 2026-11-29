import { noindexMetadata } from "@/lib/seo";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { getFlowState } from "@/lib/flow/server";
import { signedStreamUrl } from "@/lib/bunny";
import { MediaSettingsClient, type MediaVideo } from "./MediaSettingsClient";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Your media");

export default async function MediaSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // Creator surface. The Settings row is hidden for everyone else, so this is
  // the direct-URL guard  -  the same canonical predicate /upload enforces
  // (CREATOR/ADMIN, or a BRAND with an APPROVED creator application; plan is
  // irrelevant). Request-cached: the (main) layout already resolved it.
  const flow = await getFlowState();
  if (!flow.canUpload) redirect("/become-creator");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_videos");

  let videos: MediaVideo[] = [];

  if (error) {
    console.error("[settings/media] get_my_videos failed:", error.message);
  } else {
    const rawItems = (data as { items?: unknown } | null)?.items;
    const items = (Array.isArray(rawItems) ? rawItems : []) as Record<string, unknown>[];
    videos = items.map((item) => ({
      id: String(item.id ?? ""),
      title: typeof item.title === "string" ? item.title : "",
      thumbnailUrl:
        typeof item.thumbnailUrl === "string" && item.thumbnailUrl
          ? signedStreamUrl(item.thumbnailUrl, 24 * 60 * 60)
          : null,
      status: typeof item.status === "string" ? item.status : "PENDING",
      duration: typeof item.duration === "number" ? item.duration : null,
      viewCount: typeof item.viewCount === "number" ? item.viewCount : 0,
      likeCount: typeof item.likeCount === "number" ? item.likeCount : 0,
      commentCount: typeof item.commentCount === "number" ? item.commentCount : 0,
      createdAt: typeof item.createdAt === "string" ? item.createdAt : null,
    }));
  }

  return <MediaSettingsClient videos={videos} userId={user.id} />;
}
