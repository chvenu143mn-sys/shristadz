import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";
import { BEST_QUERIES } from "@/lib/bestQueries";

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

  const bestRoutes: MetadataRoute.Sitemap = BEST_QUERIES.map((slug) => ({
    url: `${SITE_URL}/best/${slug}`,
    changeFrequency: "weekly",
    priority: 0.7,
  }));

  let supabaseData: {
    videos?: { id: string; updatedAt: string }[];
    creators?: { username: string; updatedAt: string }[];
    brands?: { id: string; updatedAt: string }[];
    categories?: { id: string; createdAt: string }[];
  } = {};
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_sitemap_data");
    if (!error) supabaseData = (data ?? {}) as typeof supabaseData;
  } catch {
  }

  const d = supabaseData;

  const videoRoutes: MetadataRoute.Sitemap = (d.videos ?? []).map((v) => ({
    url: `${SITE_URL}/video/${v.id}`,
    lastModified: v.updatedAt,
    changeFrequency: "daily",
    priority: 0.7,
  }));

  const creatorRoutes: MetadataRoute.Sitemap = (d.creators ?? [])
    .filter((c) => c.username)
    .map((c) => ({
      url: `${SITE_URL}/u/${c.username}`,
      lastModified: c.updatedAt,
      changeFrequency: "weekly",
      priority: 0.6,
    }));

  const brandRoutes: MetadataRoute.Sitemap = (d.brands ?? []).map((b) => ({
    url: `${SITE_URL}/brand/${b.id}`,
    lastModified: b.updatedAt,
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  const categoryRoutes: MetadataRoute.Sitemap = (d.categories ?? []).map((c) => ({
    url: `${SITE_URL}/category/${c.id}`,
    lastModified: c.createdAt,
    changeFrequency: "weekly",
    priority: 0.5,
  }));

  return [
    ...staticRoutes,
    ...bestRoutes,
    ...videoRoutes,
    ...creatorRoutes,
    ...brandRoutes,
    ...categoryRoutes,
  ];
}
