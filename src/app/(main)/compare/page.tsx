import { createClient } from "@/lib/supabase/server";
import CompareClient from "./CompareClient";
import "@/features/operate/operate.css";

export const dynamic = "force-dynamic";

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const { ids: idsParam } = await searchParams;
  const ids = (idsParam ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 3);

  if (ids.length === 0) {
    return (
      <div className="op-root">
        <div className="op-page-pad">
          <h1 className="op-h1">Compare karo · Side-by-side</h1>
          <p className="op-sub">Koi product compare me nahi hai. Discover se &ldquo;Compare karo&rdquo; dabao.</p>
        </div>
      </div>
    );
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("ProductLink")
    .select("id, title, price, imageUrl, realImageUrl, variant, quantity, description, goodFor, skipIf, storeName, url, Video!inner(status)")
    .in("id", ids)
    .eq("Video.status", "PUBLISHED");

  const rows = (data as unknown as Array<Record<string, unknown>> | null) ?? [];
  const byId = new Map(rows.map((r) => [String(r.id), r]));
  const ordered = ids.map((id) => byId.get(id)).filter(Boolean) as Array<Record<string, unknown>>;

  return <CompareClient ids={ids} products={ordered} />;
}
