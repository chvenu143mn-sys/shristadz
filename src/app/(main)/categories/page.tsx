import { cachedJson } from "@/lib/redis";
import { createClient } from "@/lib/supabase/server";
import CategoriesClient from "./CategoriesClient";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const categories = await cachedJson("categories:v1", 300, async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_categories_with_counts");
    if (error) throw error;
    return (data ?? []).map((c: any) => ({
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
