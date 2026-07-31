import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/session";

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const { title, description, videoUrl, thumbnailUrl, duration, categoryId, products } =
      await request.json();

    if (!title || !videoUrl || !categoryId) {
      return NextResponse.json(
        { error: "Title, videoUrl, and categoryId are required" },
        { status: 400 }
      );
    }

    const video = await prisma.video.create({
      data: {
        creatorId: user.id,
        title,
        description,
        videoUrl,
        thumbnailUrl,
        duration,
        categoryId,
        status: "PUBLISHED",
        contentType: "REVIEW",
        products: products?.length
          ? {
              create: products.map((p: Record<string, unknown>) => ({
                title: p.title as string,
                url: p.url as string,
                price: p.price as string | null,
                imageUrl: p.imageUrl as string | null,
                isAffiliate: p.isAffiliate as boolean,
              })),
            }
          : undefined,
      },
      include: { products: true },
    });

    await prisma.user.update({
      where: { id: user.id },
      data: { videoCount: { increment: 1 } },
    });

    return NextResponse.json({ video });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Upload API error:", error);
    return NextResponse.json({ error: "Failed to upload video" }, { status: 500 });
  }
}