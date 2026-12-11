import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cachedJson } from "@/lib/redis";
import { loadFeed } from "@/features/feed/loadFeed";
import { apiCategory, apiVideo, type RawVideo } from "@/features/feed/mappers";
import { getFlowState } from "@/lib/flow/server";
import { LoadError } from "@/components/states/LoadError";
import { colors as C } from "@/design-system";
import CategoryClient from "./CategoryClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return {
    title: "Product Videos",
    description: "Discover videos for products in this category on Getnayi  -  authentic reviews, tutorials, and demos from real creators.",
    alternates: { canonical: `/category/${id}` },
    openGraph: {
      title: "Product Videos | Getnayi",
      description: "Discover videos for products in this category on Getnayi.",
      type: "website",
      siteName: "Getnayi",
      locale: "en_IN",
    },
  };
}

export default async function CategoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let cats: Array<{
    id: string;
    name: string;
    slug: string;
    icon?: string;
    imageUrl: string | null;
    videoCount: number;
  }> | null = null;
  let feed: Awaited<ReturnType<typeof loadFeed>>;
  try {
    [cats, feed] = await Promise.all([
      cachedJson("categories:v1", 300, async () => {
        const supabase = await createClient();
        const { data, error } = await supabase.rpc("get_categories_with_counts");
        if (error) throw error;
        return (Array.isArray(data) ? data : []).map((c: any) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          icon: c.icon,
          imageUrl: c.imageUrl ?? null,
          videoCount: c.videoCount ?? 0,
        }));
      }),
      loadFeed(new URLSearchParams({ category: id, limit: "50" })),
    ]);
  } catch (error) {
    console.error("[category] load failed:", error);
    return (
      <div style={{ maxWidth: 960, margin: "0 auto", padding: "0 16px 48px", color: C.ink }}>
        <LoadError
          title="Couldn't load this category"
          description="Something went wrong while fetching this category. Check your connection and try again."
        />
      </div>
    );
  }

  const found = (cats ?? []).find((c) => c.slug === id || c.id === id);
  const category = found ? apiCategory(found) : null;
  // An unknown category slug is a real 404, not an empty browse page.
  if (!category) notFound();
  const videos = ((feed.videos ?? []) as RawVideo[]).map(apiVideo);
  // Request-cached: the (main) layout's enforceFlow() already resolved this.
  const flow = await getFlowState();

  const categories = (cats ?? []).map((c) => ({ id: c.id, slug: c.slug, name: c.name }));

  return (
    <CategoryClient
      category={category}
      videos={videos}
      canUpload={flow.canUpload}
      categories={categories}
    />
  );
}
