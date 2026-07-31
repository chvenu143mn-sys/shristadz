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

    const existingSave = await prisma.save.findUnique({
      where: { userId_videoId: { userId: user.id, videoId } },
    });

    if (existingSave) {
      await prisma.save.delete({ where: { id: existingSave.id } });
      await prisma.video.update({
        where: { id: videoId },
        data: { saveCount: { decrement: 1 } },
      });
      return NextResponse.json({ saved: false });
    }

    await prisma.save.create({ data: { userId: user.id, videoId } });
    await prisma.video.update({
      where: { id: videoId },
      data: { saveCount: { increment: 1 } },
    });

    return NextResponse.json({ saved: true });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Save API error:", error);
    return NextResponse.json({ error: "Failed to toggle save" }, { status: 500 });
  }
}