import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { cachedJson } from "@/lib/redis";
import { withTimeout } from "@/lib/with-timeout";
import { mapDealCard, type DealCard } from "@/lib/deals";

export type DealCategory = { id: string; name: string };

export type LoadedDeals = {
  items: DealCard[];
  categories: DealCategory[];
  hasDeals: boolean;
};

async function fetchDeals(supabase: Awaited<ReturnType<typeof createClient>>): Promise<LoadedDeals> {
  const [deals, cats] = await Promise.all([
    withTimeout(supabase.rpc("get_deals", { p_category: null, p_limit: 24, p_offset: 0, p_q: null }), 8000),
    withTimeout(
      supabase.from("Category").select("id, name").order("name", { ascending: true }).limit(12),
      8000
    ),
  ]);
  if (deals.error) throw deals.error;
  if (cats.error) throw cats.error;
  const rows = (deals.data ?? []) as Array<Record<string, unknown>>;
  const items = rows.map(mapDealCard);
  return {
    items,
    categories: (cats.data ?? []) as DealCategory[],
    hasDeals: items.length > 0,
  };
}

export async function loadDeals(): Promise<LoadedDeals> {
  const supabase = await createClient();
  let user = null;
  try {
    user = await getCurrentUser(supabase);
  } catch (error) {
    console.error("Deals user resolve error:", error);
    user = null;
  }
  if (user) return fetchDeals(supabase);
  return cachedJson("deals:v1", 120, () => fetchDeals(supabase));
}
