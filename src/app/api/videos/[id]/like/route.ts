import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/session";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: videoId } = await params;

    const existingLike = await prisma.like.findUnique({
      where: { userId_videoId: { userId: user.id, videoId } },
    });

    if (existingLike) {
      await prisma.like.delete({ where: { id: existingLike.id } });
      await prisma.video.update({
        where: { id: videoId },
        data: { likeCount: { decrement: 1 } },
      });
      return NextResponse.json({ liked: false });
    }

    await prisma.like.create({
      data: { userId: user.id, videoId },
    });
    await prisma.video.update({
      where: { id: videoId },
      data: { likeCount: { increment: 1 } },
    });

    const video = await prisma.video.findUnique({
      where: { id: videoId },
      select: { creatorId: true },
    });

    if (video && video.creatorId !== user.id) {
      await prisma.notification.create({
        data: {
          userId: video.creatorId,
          type: "LIKE",
          title: `${user.name || user.username} liked your video`,
          body: user.name || user.username,
        },
      });
    }

    return NextResponse.json({ liked: true });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Like API error:", error);
    return NextResponse.json({ error: "Failed to toggle like" }, { status: 500 });
  }
}