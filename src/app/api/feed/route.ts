import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { clampLimit } from "@/lib/validate";
import { signedStreamUrl } from "@/lib/bunny";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const user = await getCurrentUser();
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const limit = clampLimit(searchParams.get("limit"), 50, 10);
    const tab = searchParams.get("tab") || "for-you";
    const categorySlug = searchParams.get("category");
    const creatorId = searchParams.get("creatorId");

    let creatorIds: string[] | null = null;
    if (tab === "following" && user) {
      const { data: follows } = await supabase
        .from("Follow")
        .select("followingId")
        .eq("followerId", user.id);
      creatorIds = follows?.map((f) => f.followingId) ?? [];
      if (creatorIds.length === 0) return NextResponse.json({ videos: [], nextCursor: undefined });
    }

    let cursorTs: string | null = null;
    let cursorId: string | null = null;
    if (cursor) {
      const [ts, id] = cursor.split("|");
      cursorTs = ts || null;
      cursorId = id || null;
    }

    const { data, error } = await supabase.rpc("get_feed_videos", {
      p_limit: limit,
      p_cursor_ts: cursorTs,
      p_cursor_id: cursorId,
      p_creator_id: creatorId ?? null,
      p_category_slug: categorySlug ?? null,
      p_creator_ids: creatorIds,
      p_viewer_id: user?.id ?? null,
    });
    if (error) throw error;

    const videos = (data as { videos: unknown[]; nextCursor: string | null })?.videos ?? [];
    const nextCursor = (data as { videos: unknown[]; nextCursor: string | null })?.nextCursor ?? undefined;

    const formatted = videos.map((v: any) => ({
      id: v.id,
      title: v.title,
      description: v.description,
      videoUrl: signedStreamUrl(v.videoUrl, 10 * 60),
      thumbnailUrl: v.thumbnailUrl ? signedStreamUrl(v.thumbnailUrl, 24 * 60 * 60) : v.thumbnailUrl,
      duration: v.duration,
      contentType: v.contentType,
      viewCount: v.viewCount,
      likeCount: v.likeCount ?? 0,
      commentCount: v.commentCount ?? 0,
      saveCount: v.saveCount ?? 0,
      isLiked: v.isLiked ?? false,
      isSaved: v.isSaved ?? false,
      createdAt: v.createdAt,
      creator: v.creator
        ? {
            id: v.creator.id,
            username: v.creator.username,
            name: v.creator.name,
            image: v.creator.image,
            isVerified: v.creator.isVerified,
            followerCount: v.creator.followerCount,
            followingCount: v.creator.followingCount,
            displayName: v.creator.creatorProfile?.displayName ?? null,
            tagline: v.creator.creatorProfile?.tagline ?? null,
          }
        : null,
      products: (v.products ?? []).map((p: any) => ({
        id: p.id,
        title: p.title,
        url: p.url,
        price: p.price,
        imageUrl: p.imageUrl,
        isAffiliate: p.isAffiliate,
      })),
      category: v.category ?? null,
    }));

    return NextResponse.json({ videos: formatted, nextCursor });
  } catch (error) {
    console.error("Feed API error:", error);
    return NextResponse.json({ error: "Failed to fetch feed" }, { status: 500 });
  }
}
