import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import CompareClient from "./CompareClient";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";
import "@/features/operate/operate.css";

export const dynamic = "force-dynamic";

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const { ids: idsParam } = await searchParams;
  const ids = (idsParam ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 3);

  if (ids.length === 0) {
    return (
      <div className="op-root">
        <div className="op-page-pad" style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 12, paddingTop: 48 }}>
          <DiscoveryPath size={96} variant="compare" animate={false} />
          <h1 className="op-h1">Compare side-by-side</h1>
          <p className="op-sub" style={{ maxWidth: 280 }}>No products in compare yet. Tap Scale on a product — up to 3, with variant and size together.</p>
          <Link href="/discover" className="op-btn-accent" style={{ marginTop: 8 }}>
            Browse Discover
          </Link>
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
