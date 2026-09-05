"use client";

import Link from "next/link";
import { Trash2, GitCompare } from "lucide-react";
import { useCompare } from "@/features/products/compareStore";
import { CompareCard } from "./parts/CompareCard";
import { CompareDiffTable } from "./parts/CompareDiffTable";
import "@/features/operate/operate.css";

export default function CompareClient({ ids, products }: { ids: string[]; products: Array<Record<string, unknown>> }) {
  const { clear } = useCompare();

  if (products.length === 0) {
    return (
      <div className="op-root">
        <div className="op-page-pad" style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 12, paddingTop: 48 }}>
          <div style={{width:60,height:60,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><GitCompare size={27} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
          <h1 className="op-h1">Compare karo · Side-by-side</h1>
          <p className="op-sub" style={{ maxWidth: 280 }}>Koi product compare me nahi hai. Product pe Scale dabao — max 3, variant + size ek saath dekho.</p>
          <Link href="/discover" className="op-btn-accent" style={{ marginTop: 8 }}>
            Discover dekho
          </Link>
        </div>
      </div>
    );
  }

  const prices = products.map((p) => (typeof p.price === "string" ? p.price : p.price != null ? String(p.price) : null));
  const uniquePrice = new Set(prices.filter(Boolean)).size > 1;
  const variants = products.map((p) => (typeof p.variant === "string" ? p.variant : null));
  const hasAnyVariant = variants.some(Boolean);
  const uniqueVariant = new Set(variants.filter(Boolean)).size > 1;
  const quantities = products.map((p) => (typeof p.quantity === "string" ? p.quantity : null));
  const hasAnyQty = quantities.some(Boolean);

  return (
    <div className="op-root">
      <div className="op-compare-head">
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1 className="op-h1">Compare karo · Side-by-side</h1>
          <p className="op-sub">{products.length} products · Sab saath me dekho, phir decide karo — variant, size aur verdict ek saath</p>
        </div>
        <button type="button" onClick={clear} className="op-compare-clear">
          <Trash2 size={14} /> Clear
        </button>
      </div>

      <div className="op-compare-scroll">
        <div className="op-compare-grid" style={{ gridTemplateColumns: `repeat(${products.length}, minmax(220px, 1fr))` }}>
          {products.map((p, idx) => (
            <CompareCard key={String(p.id)} product={p} index={idx} uniquePrice={uniquePrice} />
          ))}
        </div>
      </div>

      {products.length >= 2 && (
        <CompareDiffTable products={products} prices={prices} variants={variants} quantities={quantities} uniqueVariant={uniqueVariant} />
      )}

      <div className="op-compare-tip">Tip: Add up to 3 from product pages. Creator ka &ldquo;Good for / Skip if&rdquo; har product pe alag hota hai — compare tabhi useful.</div>
    </div>
  );
}
