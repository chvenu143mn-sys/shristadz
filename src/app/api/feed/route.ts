import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const user = await getCurrentUser();
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const limit = Math.min(parseInt(searchParams.get("limit") || "10"), 50);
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

    let query = supabase
      .from("Video")
      .select(`
        id, title, description, videoUrl, thumbnailUrl, duration, contentType, viewCount,
        createdAt,
        creator:User!Video_creatorId_fkey(id, username, name, image, isVerified, followerCount, followingCount, creatorProfile:CreatorProfile(displayName, tagline)),
        products:ProductLink(id, title, url, price, imageUrl, isAffiliate),
        category:Category(id, name, slug),
        likes:Like(count), comments:Comment(count), saves:Save(count)
      `)
      .eq("status", "PUBLISHED")
      .order("createdAt", { ascending: false })
      .limit(limit + 1);

    if (cursor) query = query.lt("createdAt", cursor);
    if (creatorIds) query = query.in("creatorId", creatorIds);
    if (creatorId) query = query.eq("creatorId", creatorId);
    if (categorySlug) {
      const { data: category } = await supabase
        .from("Category")
        .select("id")
        .eq("slug", categorySlug)
        .maybeSingle();
      if (!category) return NextResponse.json({ videos: [], nextCursor: undefined });
      query = query.eq("categoryId", category.id);
    }

    const { data: videos, error } = await query;
    if (error) throw error;

    let nextCursor: string | undefined;
    if (videos.length > limit) {
      const next = videos.pop();
      nextCursor = next!.id;
    }

    const videoIds = videos.map((v) => v.id);
    let userLikes: string[] = [], userSaves: string[] = [];
    if (user && videoIds.length > 0) {
      const [{ data: likes }, { data: saves }] = await Promise.all([
        supabase.from("Like").select("videoId").eq("userId", user.id).in("videoId", videoIds),
        supabase.from("Save").select("videoId").eq("userId", user.id).in("videoId", videoIds),
      ]);
      userLikes = likes?.map((l) => l.videoId) ?? [];
      userSaves = saves?.map((s) => s.videoId) ?? [];
    }

    const formatted = videos.map((v) => {
      const creator = Array.isArray(v.creator) ? v.creator[0] : v.creator;
      const creatorProfile = Array.isArray(creator?.creatorProfile) ? creator?.creatorProfile[0] : creator?.creatorProfile;
      return {
        id: v.id,
        title: v.title,
        description: v.description,
        videoUrl: v.videoUrl,
        thumbnailUrl: v.thumbnailUrl,
        duration: v.duration,
        contentType: v.contentType,
        viewCount: v.viewCount,
        likeCount: v.likes?.[0]?.count ?? 0,
        commentCount: v.comments?.[0]?.count ?? 0,
        saveCount: v.saves?.[0]?.count ?? 0,
        isLiked: userLikes.includes(v.id),
        isSaved: userSaves.includes(v.id),
        createdAt: v.createdAt,
        creator: creator ? {
          id: creator.id,
          username: creator.username,
          name: creator.name,
          image: creator.image,
          isVerified: creator.isVerified,
          followerCount: creator.followerCount,
          followingCount: creator.followingCount,
          displayName: creatorProfile?.displayName,
          tagline: creatorProfile?.tagline,
        } : null,
        products: (v.products ?? []).map((p: any) => ({
          id: p.id, title: p.title, url: p.url, price: p.price, imageUrl: p.imageUrl, isAffiliate: p.isAffiliate,
        })),
        category: Array.isArray(v.category) ? v.category[0] : v.category,
      };
    });

    return NextResponse.json({ videos: formatted, nextCursor });
  } catch (error) {
    console.error("Feed API error:", error);
    return NextResponse.json({ error: "Failed to fetch feed" }, { status: 500 });
  }
}
