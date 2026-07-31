import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/session";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: targetUserId } = await params;

    if (user.id === targetUserId) {
      return NextResponse.json({ error: "Cannot follow yourself" }, { status: 400 });
    }

    const existingFollow = await prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: user.id, followingId: targetUserId } },
    });

    if (existingFollow) {
      await prisma.follow.delete({ where: { id: existingFollow.id } });
      await prisma.user.update({
        where: { id: targetUserId },
        data: { followerCount: { decrement: 1 } },
      });
      await prisma.user.update({
        where: { id: user.id },
        data: { followingCount: { decrement: 1 } },
      });
      return NextResponse.json({ following: false });
    }

    await prisma.follow.create({
      data: { followerId: user.id, followingId: targetUserId },
    });
    await prisma.user.update({
      where: { id: targetUserId },
      data: { followerCount: { increment: 1 } },
    });
    await prisma.user.update({
      where: { id: user.id },
      data: { followingCount: { increment: 1 } },
    });

    await prisma.notification.create({
      data: {
        userId: targetUserId,
        type: "FOLLOW",
        title: `${user.name || user.username} started following you`,
        body: user.name || user.username,
      },
    });

    return NextResponse.json({ following: true });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Follow API error:", error);
    return NextResponse.json({ error: "Failed to toggle follow" }, { status: 500 });
  }
}