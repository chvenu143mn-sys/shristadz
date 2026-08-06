import type { MetadataRoute } from "next";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://getnayi.com";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: SITE_URL, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/feed`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/discover`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/trending`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/search`, changeFrequency: "weekly", priority: 0.6 },
  ];

  const supabase = createAdminClient();

  const [{ data: videos }, { data: creators }, { data: brands }, { data: categories }] =
    await Promise.all([
      supabase
        .from("Video")
        .select("id, updatedAt")
        .eq("status", "PUBLISHED"),
      supabase.from("User").select("id, username, updatedAt").eq("role", "CREATOR"),
      supabase.from("User").select("id, updatedAt").eq("role", "BRAND"),
      supabase.from("Category").select("id, updatedAt"),
    ]);

  const videoRoutes: MetadataRoute.Sitemap = (videos ?? []).map((v) => ({
    url: `${SITE_URL}/video/${v.id}`,
    lastModified: v.updatedAt,
    changeFrequency: "daily",
    priority: 0.7,
  }));

  const creatorRoutes: MetadataRoute.Sitemap = (creators ?? [])
    .filter((c) => c.username)
    .map((c) => ({
      url: `${SITE_URL}/u/${c.username}`,
      lastModified: c.updatedAt,
      changeFrequency: "weekly",
      priority: 0.6,
    }));

  const brandRoutes: MetadataRoute.Sitemap = (brands ?? []).map((b) => ({
    url: `${SITE_URL}/brand/${b.id}`,
    lastModified: b.updatedAt,
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  const categoryRoutes: MetadataRoute.Sitemap = (categories ?? []).map((c) => ({
    url: `${SITE_URL}/category/${c.id}`,
    lastModified: c.updatedAt,
    changeFrequency: "weekly",
    priority: 0.5,
  }));

  return [
    ...staticRoutes,
    ...videoRoutes,
    ...creatorRoutes,
    ...brandRoutes,
    ...categoryRoutes,
  ];
}
