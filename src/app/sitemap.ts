import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";
import { BEST_QUERIES } from "@/lib/bestQueries";
import { siteUrl } from "@/lib/site";
import { toW3cLastmod } from "@/lib/lastmod";
import { getGrievanceOfficer } from "@/lib/grievance-officer";

export const dynamic = "force-dynamic";

const SITE_URL = siteUrl();

// Sitemaps must contain only canonical, 200-OK URLs (Google re-crawls and
// flags anything that redirects). `/` IS the feed now and is the canonical
// home, so it is listed and `/feed` is not (it canonicalises to `/`).
// `/search` still redirects to /discover, so it stays out  -  discovered through
// internal links anyway.
//
// The second guard keeps test fixtures out of production: e2e runs have been
// publishing PUBLISHED rows to the live DB (`testvideo-*`, `e2e00001-…`,
// `e2ebilling…`). Filtering here is a guard, not the cure  -  the fixtures should
// not exist in prod at all (docs/seo/indexing-fix-2026-10-03.md).
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const E2E_MARKER_RE = /e2e/i;

function isRealVideoId(id: string): boolean {
  return UUID_RE.test(id) && !E2E_MARKER_RE.test(id);
}

function isRealHandle(username: string): boolean {
  return Boolean(username) && !E2E_MARKER_RE.test(username);
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    // Bare origin (no trailing slash) to match the canonical Next emits for "/"
    //  -  a sitemap loc that differs from the page's declared canonical dilutes
    // the signal.
    { url: `${SITE_URL}`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/discover`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/trending`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/categories`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/hashtags`, changeFrequency: "daily", priority: 0.7 },
    { url: `${SITE_URL}/help`, changeFrequency: "monthly", priority: 0.5 },
  ];

  const bestRoutes: MetadataRoute.Sitemap = BEST_QUERIES.map((slug) => ({
    url: `${SITE_URL}/best/${slug}`,
    changeFrequency: "weekly",
    priority: 0.7,
  }));

  // `/legal` is always live. The grievance page 404s until the officer block is
  // configured, and a sitemap must never contain a URL that is not 200 OK, so
  // it is listed only when the AppSetting keys exist.
  const officer = await getGrievanceOfficer();
  const legalRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/legal`, changeFrequency: "monthly", priority: 0.4 },
  ];
  if (officer) {
    legalRoutes.push({
      url: `${SITE_URL}/legal/grievance-policy`,
      changeFrequency: "monthly",
      priority: 0.3,
    });
  }

  let supabaseData: {
    videos?: { id: string; updatedAt: string }[];
    creators?: { username: string; updatedAt: string }[];
    brands?: { id: string; updatedAt: string }[];
    categories?: { id: string; createdAt: string }[];
    hashtags?: { tag: string; createdAt: string }[];
  } = {};
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_sitemap_data");
    if (!error) supabaseData = (data ?? {}) as typeof supabaseData;
  } catch {
    // The sitemap still emits its static routes when Supabase is unreachable  -  supabaseData keeps the empty defaults declared above.
  }

  const d = supabaseData;

  const videoRoutes: MetadataRoute.Sitemap = (d.videos ?? [])
    .filter((v) => isRealVideoId(v.id))
    .map((v) => ({
      url: `${SITE_URL}/video/${v.id}`,
      lastModified: toW3cLastmod(v.updatedAt),
      changeFrequency: "daily",
      priority: 0.7,
    }));

  const creatorRoutes: MetadataRoute.Sitemap = (d.creators ?? [])
    .filter((c) => isRealHandle(c.username))
    .map((c) => ({
      url: `${SITE_URL}/u/${c.username}`,
      lastModified: toW3cLastmod(c.updatedAt),
      changeFrequency: "weekly",
      priority: 0.6,
    }));

  const brandRoutes: MetadataRoute.Sitemap = (d.brands ?? []).map((b) => ({
    url: `${SITE_URL}/brand/${b.id}`,
    lastModified: toW3cLastmod(b.updatedAt),
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  const categoryRoutes: MetadataRoute.Sitemap = (d.categories ?? []).map((c) => ({
    url: `${SITE_URL}/category/${c.id}`,
    lastModified: toW3cLastmod(c.createdAt),
    changeFrequency: "weekly",
    priority: 0.5,
  }));

  const hashtagRoutes: MetadataRoute.Sitemap = (d.hashtags ?? [])
    .filter((h) => Boolean(h.tag) && !E2E_MARKER_RE.test(h.tag))
    .map((h) => ({
      url: `${SITE_URL}/h/${encodeURIComponent(h.tag)}`,
      lastModified: toW3cLastmod(h.createdAt),
      changeFrequency: "daily",
      priority: 0.5,
    }));

  return [
    ...staticRoutes,
    ...bestRoutes,
    ...legalRoutes,
    ...videoRoutes,
    ...creatorRoutes,
    ...brandRoutes,
    ...categoryRoutes,
    ...hashtagRoutes,
  ];
}
