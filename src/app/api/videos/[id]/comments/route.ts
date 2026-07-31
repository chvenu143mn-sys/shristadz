import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/session";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: videoId } = await params;
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const limit = parseInt(searchParams.get("limit") || "20");

    const comments = await prisma.comment.findMany({
      where: { videoId },
      take: limit + 1,
      cursor: cursor ? { id: cursor } : undefined,
      orderBy: { createdAt: "desc" },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            name: true,
            image: true,
            isVerified: true,
          },
        },
      },
    });

    let nextCursor: string | undefined;
    if (comments.length > limit) {
      const nextComment = comments.pop();
      nextCursor = nextComment!.id;
    }

    const formattedComments = comments.map((comment) => ({
      id: comment.id,
      text: comment.text,
      createdAt: comment.createdAt.toISOString(),
      user: comment.user,
    }));

    return NextResponse.json({ comments: formattedComments, nextCursor });
  } catch (error) {
    console.error("Comments GET error:", error);
    return NextResponse.json({ error: "Failed to fetch comments" }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: videoId } = await params;
    const { text } = await request.json();

    if (!text || text.trim().length === 0) {
      return NextResponse.json({ error: "Comment text required" }, { status: 400 });
    }

    const comment = await prisma.comment.create({
      data: {
        userId: user.id,
        videoId,
        text: text.trim(),
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            name: true,
            image: true,
            isVerified: true,
          },
        },
      },
    });

    await prisma.video.update({
      where: { id: videoId },
      data: { commentCount: { increment: 1 } },
    });

    const video = await prisma.video.findUnique({
      where: { id: videoId },
      select: { creatorId: true },
    });

    if (video && video.creatorId !== user.id) {
      await prisma.notification.create({
        data: {
          userId: video.creatorId,
          type: "COMMENT",
          title: `${user.name || user.username} commented on your video`,
          body: text.trim(),
        },
      });
    }

    return NextResponse.json({
      comment: {
        id: comment.id,
        text: comment.text,
        createdAt: comment.createdAt.toISOString(),
        user: comment.user,
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Comments POST error:", error);
    return NextResponse.json({ error: "Failed to create comment" }, { status: 500 });
  }
}