import type { Metadata } from "next";
import { cachedJson } from "@/lib/redis";
import { createClient } from "@/lib/supabase/server";
import CategoriesClient from "./CategoriesClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Product Categories - Video Discovery",
  description:
    "Browse products by category on Getnayi  -  discover videos for tech, fashion, beauty, home appliances, and more. Find authentic product reviews from real users.",
  keywords: [
    "product categories",
    "product discovery",
    "tech products",
    "fashion videos",
    "beauty tutorials",
    "home appliances",
    "Indian products",
  ],
  alternates: { canonical: "/categories" },
  openGraph: {
    title: "Product Categories - Video Discovery | Getnayi",
    description:
      "Browse products by category on Getnayi  -  discover authentic reviews for tech, fashion, beauty, home, and more.",
    type: "website",
    siteName: "Getnayi",
  },
};

export default async function CategoriesPage() {
  // A DB failure renders an explicit retry card  -  never the "No categories
  // yet" empty state, which would read as a content problem.
  let categories: Array<{
    id: string;
    name: string;
    label: string;
    slug: string;
    icon?: string;
    imageUrl: string | null;
    videoCount: number;
  }> = [];
  let loadError = false;
  try {
    const rows = await cachedJson("categories:v1", 300, async () => {
      const supabase = await createClient();
      const { data, error } = await supabase.rpc("get_categories_with_counts");
      if (error) throw error;
      return (Array.isArray(data) ? data : []).map((c: any) => ({
        id: c.id,
        name: c.name,
        label: c.name,
        slug: c.slug,
        icon: c.icon,
        imageUrl: c.imageUrl ?? null,
        videoCount: c.videoCount ?? 0,
      }));
    });
    categories = rows ?? [];
  } catch (error) {
    console.error("[categories] load failed:", error);
    loadError = true;
  }

  return <CategoriesClient categories={categories} loadError={loadError} />;
}
