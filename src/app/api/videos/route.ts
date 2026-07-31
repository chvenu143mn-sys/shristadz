import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import {
  createStreamVideo,
  uploadStreamVideo,
  uploadStorageFile,
  streamUrls,
  isStreamConfigured,
} from "@/lib/bunny";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in to upload" } },
      { status: 401 }
    );
  }

  if (!isStreamConfigured()) {
    return NextResponse.json(
      { error: { code: "NOT_CONFIGURED", message: "Video service is not configured" } },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const video = formData.get("video") as File | null;
    const caption = String(formData.get("caption") ?? "").trim();
    const categorySlug = String(formData.get("category") ?? "").trim();
    const productTitle = String(formData.get("productTitle") ?? "").trim();
    const productUrl = String(formData.get("productUrl") ?? "").trim();
    const productPrice = String(formData.get("productPrice") ?? "").trim();
    const cover = formData.get("cover") as File | null;

    if (!video || !caption || !categorySlug) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Video, caption and category are required" } },
        { status: 400 }
      );
    }

    const category = await prisma.category.findUnique({ where: { slug: categorySlug } });
    if (!category) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Unknown category" } },
        { status: 400 }
      );
    }

    const guid = await createStreamVideo(caption.slice(0, 80));
    await uploadStreamVideo(guid, video);
    const urls = streamUrls(guid);

    let thumbnailUrl: string | null = null;
    if (cover) {
      try {
        const ext = cover.name.split(".").pop() ?? "jpg";
        thumbnailUrl = await uploadStorageFile(`covers/${guid}.${ext}`, cover);
      } catch {
        thumbnailUrl = null;
      }
    }

    const record = await prisma.video.create({
      data: {
        creatorId: user.id,
        title: caption,
        description: caption,
        videoUrl: urls.hls,
        thumbnailUrl: thumbnailUrl ?? urls.thumbnail,
        status: "PENDING",
        categoryId: category.id,
        products:
          productTitle && productUrl
            ? {
                create: {
                  title: productTitle,
                  url: productUrl,
                  price: productPrice || null,
                },
              }
            : undefined,
      },
    });

    await prisma.user.update({
      where: { id: user.id },
      data: { videoCount: { increment: 1 } },
    });

    return NextResponse.json(
      { data: { id: record.id, guid, videoUrl: urls.hls, thumbnailUrl: urls.thumbnail } },
      { status: 201 }
    );
  } catch (err) {
    console.error("[upload] error", err);
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Upload failed. Try again." } },
      { status: 500 }
    );
  }
}
