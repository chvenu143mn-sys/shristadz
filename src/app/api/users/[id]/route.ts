import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getCurrentUser();
    const { id } = await params;

    const user = await prisma.user.findUnique({
      where: { id },
      include: {
        creatorProfile: {
          select: { displayName: true, tagline: true, categoryId: true, socialLinks: true },
        },
        brandProfile: {
          select: { brandName: true, description: true, logo: true, website: true, categoryId: true },
        },
        _count: {
          select: { videos: true, followsReceived: true, followsGiven: true },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    let isFollowing = false;
    if (currentUser && currentUser.id !== user.id) {
      const follow = await prisma.follow.findUnique({
        where: { followerId_followingId: { followerId: currentUser.id, followingId: user.id } },
      });
      isFollowing = !!follow;
    }

    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        bio: user.bio,
        image: user.image,
        isVerified: user.isVerified,
        role: user.role,
        videoCount: user._count.videos,
        followerCount: user._count.followsReceived,
        followingCount: user._count.followsGiven,
        isFollowing,
        creatorProfile: user.creatorProfile,
        brandProfile: user.brandProfile,
      },
    });
  } catch (error) {
    console.error("User profile API error:", error);
    return NextResponse.json({ error: "Failed to fetch profile" }, { status: 500 });
  }
}