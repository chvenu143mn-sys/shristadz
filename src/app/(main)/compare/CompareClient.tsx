"use client";

import Link from "next/link";
import { Package, ArrowUpRight, Trash2 } from "lucide-react";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { formatPrice } from "@/utils/format";
import { useCompare } from "@/features/products/compareStore";
import "@/features/operate/operate.css";

export default function CompareClient({ ids, products }: { ids: string[]; products: Array<Record<string, unknown>> }) {
  const { clear } = useCompare();

  return (
    <div className="op-root">
      <div className="op-compare-head">
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1 className="op-h1">Compare karo · Side-by-side</h1>
          <p className="op-sub">{products.length} products · Sab saath me dekho, phir decide karo</p>
        </div>
        <button type="button" onClick={clear} className="op-compare-clear">
          <Trash2 size={14} /> Clear
        </button>
      </div>

      <div className="op-compare-scroll">
        <div className="op-compare-grid" style={{ gridTemplateColumns: `repeat(${products.length}, minmax(220px, 1fr))` }}>
          {products.map((p) => {
            const id = String(p.id);
            const price = typeof p.price === "string" ? p.price : p.price != null ? String(p.price) : null;
            const imageUrl = typeof p.imageUrl === "string" ? p.imageUrl : null;
            const title = String(p.title ?? "");
            const goodFor = typeof p.goodFor === "string" ? p.goodFor : null;
            const skipIf = typeof p.skipIf === "string" ? p.skipIf : null;
            const storeName = typeof p.storeName === "string" ? p.storeName : null;
            const url = typeof p.url === "string" ? p.url : null;
            return (
              <div key={id} className="op-compare-card">
                <div className="op-compare-img">
                  {imageUrl ? (
                    <OptimizedImage src={imageUrl} alt={title} aspectRatio="1/1" />
                  ) : (
                    <Package size={28} style={{ color: "rgba(244,245,247,.46)" }} />
                  )}
                </div>
                <div className="op-compare-body">
                  <span className="op-compare-title">{title}</span>
                  {price && <span className="op-compare-price">{formatPrice(price)}</span>}
                  {storeName && <span className="op-compare-store">{storeName}</span>}
                  <div className="op-compare-verdict">
                    {goodFor && (
                      <p>
                        <strong>Good for:</strong> {goodFor}
                      </p>
                    )}
                    {skipIf && (
                      <p>
                        <strong>Skip if:</strong> {skipIf}
                      </p>
                    )}
                    {!goodFor && !skipIf && <span className="op-compare-verdict-empty">No verdict yet — check video</span>}
                  </div>
                  {url && (
                    <a href={url} target="_blank" rel="noopener noreferrer" className="op-btn-shop">
                      Shop <ArrowUpRight size={14} />
                    </a>
                  )}
                  <Link href={`/product/${id}`} className="op-btn-view">
                    View
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="op-compare-tip">Tip: Long-press product card on discovery to add to compare. Max 3 products — kam me zyada clarity.</div>
    </div>
  );
}
