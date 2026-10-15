import type { Metadata } from "next";
import { cachedJson } from "@/lib/redis";
import { createClient } from "@/lib/supabase/server";
import CategoriesClient from "./CategoriesClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Categories",
  description:
    "Browse Getnayi videos by category — tech, fashion, beauty, home, and more.",
  alternates: { canonical: "/categories" },
};

export default async function CategoriesPage() {
  const categories = await cachedJson("categories:v1", 300, async () => {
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

  return <CategoriesClient categories={categories ?? []} />;
}
