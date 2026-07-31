import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") || "";
    const type = searchParams.get("type") || "all";
    const categoryId = searchParams.get("categoryId");
    const limit = parseInt(searchParams.get("limit") || "20");

    const results: Record<string, unknown[]> = {};

    if (type === "all" || type === "videos") {
      const videos = await prisma.video.findMany({
        where: {
          status: "PUBLISHED",
          OR: q
            ? [
                { title: { contains: q, mode: "insensitive" } },
                { description: { contains: q, mode: "insensitive" } },
              ]
            : undefined,
          categoryId: categoryId || undefined,
        },
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          creator: {
            select: {
              id: true,
              username: true,
              name: true,
              image: true,
              isVerified: true,
              creatorProfile: { select: { displayName: true } },
            },
          },
          category: { select: { id: true, name: true, slug: true } },
          _count: { select: { likes: true, comments: true } },
        },
      });
      results.videos = videos;
    }

    if (type === "all" || type === "creators") {
      const creators = await prisma.user.findMany({
        where: {
          role: "CREATOR",
          OR: q
            ? [
                { username: { contains: q, mode: "insensitive" } },
                { name: { contains: q, mode: "insensitive" } },
                { creatorProfile: { displayName: { contains: q, mode: "insensitive" } } },
              ]
            : undefined,
        },
        take: limit,
        include: {
          creatorProfile: { select: { displayName: true, tagline: true, categoryId: true } },
          _count: { select: { followsReceived: true, videos: true } },
        },
      });
      results.creators = creators;
    }

    if (type === "all" || type === "brands") {
      const brands = await prisma.user.findMany({
        where: {
          role: "BRAND",
          OR: q
            ? [
                { username: { contains: q, mode: "insensitive" } },
                { name: { contains: q, mode: "insensitive" } },
                { brandProfile: { brandName: { contains: q, mode: "insensitive" } } },
              ]
            : undefined,
        },
        take: limit,
        include: {
          brandProfile: { select: { brandName: true, description: true, logo: true } },
          _count: { select: { followsReceived: true, videos: true } },
        },
      });
      results.brands = brands;
    }

    if (type === "all" || type === "products") {
      const products = await prisma.productLink.findMany({
        where: q
          ? { title: { contains: q, mode: "insensitive" } }
          : undefined,
        take: limit,
        include: {
          video: {
            select: { id: true, title: true, thumbnailUrl: true, creatorId: true },
          },
        },
        orderBy: { createdAt: "desc" },
      });
      results.products = products;
    }

    if (type === "all" || type === "categories") {
      const categories = await prisma.category.findMany({
        where: q
          ? { name: { contains: q, mode: "insensitive" } }
          : undefined,
        take: limit,
        include: { _count: { select: { videos: true } } },
      });
      results.categories = categories;
    }

    return NextResponse.json(results);
  } catch (error) {
    console.error("Search API error:", error);
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
}