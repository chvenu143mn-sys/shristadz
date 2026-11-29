import { noindexMetadata } from "@/lib/seo";

import { requireAuth } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { clampLimit } from "@/lib/validate";
import { apiVideo, type RawVideo } from "@/features/feed/mappers";
import type { VideoPost } from "@/types";
import { SavedClient } from "./SavedClient";
import { colors as C } from "@/design-system";

// Same read GET /api/saved performs, run during the render so the grid ships in
// the SSR HTML instead of behind a skeleton + one post-hydration round trip.
// Limits/cursor defaults come from the same helpers the route uses, so the
// first page is byte-for-byte the one the client used to fetch.

export const metadata = noindexMetadata("Saved videos");

export default async function SavedPage() {
  let initialVideos: VideoPost[] | null = null;
  let initialNextCursor: string | null = null;

  try {
    const user = await requireAuth();
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_saved_videos", {
      p_user_id: user.id,
      p_limit: clampLimit(null, 50),
      p_cursor: undefined,
    });
    if (error) throw error;
    const result = data as { items?: unknown[]; nextCursor?: string | null } | null;
    const items = (result?.items ?? []) as RawVideo[];
    initialVideos = items.map(apiVideo);
    initialNextCursor = typeof result?.nextCursor === "string" ? result.nextCursor : null;
  } catch (err) {
    // Never 500 the page: null hands control back to the client fetch, which
    // keeps the login redirect (401) and the retry state working as before.
    console.error("[saved/page] initial load failed:", err instanceof Error ? err.message : String(err));
    initialVideos = null;
    initialNextCursor = null;
  }

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 16px 48px", color: C.ink }}>
      <SavedClient initialVideos={initialVideos} initialNextCursor={initialNextCursor} />
    </div>
  );
}
