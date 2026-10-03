import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";
import { BEST_QUERIES } from "@/lib/bestQueries";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

const SITE_URL = siteUrl();

// Sitemaps must contain only canonical, 200-OK URLs (Google re-crawls and
// flags anything that redirects). `/` is a permanent redirect to /feed and
// /search is a redirect to /discover, so neither belongs here — both are
// discovered through internal links anyway.
//
// The second guard keeps test fixtures out of production: e2e runs have been
// publishing PUBLISHED rows to the live DB (`testvideo-*`, `e2e00001-…`,
// `e2ebilling…`). Filtering here is a guard, not the cure — the fixtures should
// not exist in prod at all (docs/seo/indexing-fix-2026-10-03.md).
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const E2E_MARKER_RE = /e2e/i;

// Sitemap `lastmod` must be a W3C datetime, i.e. it MUST carry a timezone
// designator. The columns behind get_sitemap_data are `timestamp without time
// zone` with the database TimeZone set to UTC, so the wall-clock value is
// already UTC but serializes with no `Z`/offset — which makes every emitted
// lastmod schema-invalid. Normalizing here rather than in the RPC keeps the
// fix in one place and needs no migration.
const HAS_ZONE_RE = /(Z|[+-]\d{2}:\d{2})$/i;

function toW3cLastmod(value: string | undefined | null): string | undefined {
  if (!value) return undefined;
  const raw = value.trim();
  if (!raw) return undefined;
  if (HAS_ZONE_RE.test(raw)) return raw;
  const normalized = raw.includes("T") ? raw : raw.replace(" ", "T");
  const parsed = Date.parse(`${normalized}Z`);
  if (Number.isNaN(parsed)) return undefined;
  return new Date(parsed).toISOString();
}

function isRealVideoId(id: string): boolean {
  return UUID_RE.test(id) && !E2E_MARKER_RE.test(id);
}

function isRealHandle(username: string): boolean {
  return Boolean(username) && !E2E_MARKER_RE.test(username);
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/feed`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/discover`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/trending`, changeFrequency: "daily", priority: 0.8 },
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

  return [
    ...staticRoutes,
    ...bestRoutes,
    ...videoRoutes,
    ...creatorRoutes,
    ...brandRoutes,
    ...categoryRoutes,
  ];
}
