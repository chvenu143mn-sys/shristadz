import { createClient } from "@/lib/supabase/server";
import CompareClient from "./CompareClient";

export const dynamic = "force-dynamic";

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const { ids: idsParam } = await searchParams;
  const ids = (idsParam ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 3);

  if (ids.length === 0) {
    return (
      <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
        <div className="px-4 pt-6">
          <h1 className="text-title font-bold text-ink">Compare karo · Side-by-side</h1>
          <p className="mt-2 text-body text-ink-3">Koi product compare me nahi hai. Discover se “Compare karo” dabao.</p>
        </div>
      </main>
    );
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("ProductLink")
    .select("id, title, price, imageUrl, description, goodFor, skipIf, storeName, url, Video!inner(status)")
    .in("id", ids)
    .eq("Video.status", "PUBLISHED");

  const rows = (data as unknown as Array<Record<string, unknown>> | null) ?? [];
  const byId = new Map(rows.map((r) => [String(r.id), r]));
  const ordered = ids.map((id) => byId.get(id)).filter(Boolean) as Array<Record<string, unknown>>;

  return <CompareClient ids={ids} products={ordered} />;
}
