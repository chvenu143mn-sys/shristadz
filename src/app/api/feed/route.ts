import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const limit = parseInt(searchParams.get("limit") || "10");
    const tab = searchParams.get("tab") || "for-you";

    const where: Record<string, unknown> = {
      status: "PUBLISHED",
    };

    if (tab === "following" && user) {
      const follows = await prisma.follow.findMany({
        where: { followerId: user.id },
        select: { followingId: true },
      });
      where.creatorId = { in: follows.map((f) => f.followingId) };
    }

    const videos = await prisma.video.findMany({
      where,
      take: limit + 1,
      cursor: cursor ? { id: cursor } : undefined,
      orderBy: { createdAt: "desc" },
      include: {
        creator: {
          select: {
            id: true,
            username: true,
            name: true,
            image: true,
            isVerified: true,
            creatorProfile: {
              select: { displayName: true, tagline: true },
            },
          },
        },
        products: true,
        category: { select: { id: true, name: true, slug: true } },
        _count: { select: { likes: true, comments: true, saves: true } },
      },
    });

    let nextCursor: string | undefined;
    if (videos.length > limit) {
      const nextVideo = videos.pop();
      nextCursor = nextVideo!.id;
    }

    const videoIds = videos.map((v) => v.id);
    let userLikes: Set<string> = new Set();
    let userSaves: Set<string> = new Set();

    if (user && videoIds.length > 0) {
      const [likes, saves] = await Promise.all([
        prisma.like.findMany({
          where: { userId: user.id, videoId: { in: videoIds } },
          select: { videoId: true },
        }),
        prisma.save.findMany({
          where: { userId: user.id, videoId: { in: videoIds } },
          select: { videoId: true },
        }),
      ]);
      userLikes = new Set(likes.map((l) => l.videoId));
      userSaves = new Set(saves.map((s) => s.videoId));
    }

    const formattedVideos = videos.map((video) => ({
      id: video.id,
      title: video.title,
      description: video.description,
      videoUrl: video.videoUrl,
      thumbnailUrl: video.thumbnailUrl,
      duration: video.duration,
      contentType: video.contentType,
      viewCount: video.viewCount,
      likeCount: video._count.likes,
      commentCount: video._count.comments,
      saveCount: video._count.saves,
      isLiked: userLikes.has(video.id),
      isSaved: userSaves.has(video.id),
      createdAt: video.createdAt.toISOString(),
      creator: {
        id: video.creator.id,
        username: video.creator.username,
        name: video.creator.name,
        image: video.creator.image,
        isVerified: video.creator.isVerified,
        displayName: video.creator.creatorProfile?.displayName,
        tagline: video.creator.creatorProfile?.tagline,
      },
      products: video.products.map((p) => ({
        id: p.id,
        title: p.title,
        url: p.url,
        price: p.price,
        imageUrl: p.imageUrl,
        isAffiliate: p.isAffiliate,
      })),
      category: video.category,
    }));

    return NextResponse.json({ videos: formattedVideos, nextCursor });
  } catch (error) {
    console.error("Feed API error:", error);
    return NextResponse.json({ error: "Failed to fetch feed" }, { status: 500 });
  }
}