"use client";

import Link from "next/link";
import { Package, ArrowUpRight, Trash2, Tag, Scale, Droplets, Layers } from "lucide-react";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { formatPrice } from "@/utils/format";
import { useCompare } from "@/features/products/compareStore";
import "@/features/operate/operate.css";

function parseValue(priceStr: string | null, quantityStr: string | null): string | null {
  if (!priceStr || !quantityStr) return null;
  const price = Number(priceStr);
  if (!Number.isFinite(price) || price <= 0) return null;
  const m = quantityStr.match(/([\d.]+)\s*(ml|g|gm|gram|kg|ltr|pcs|pack)/i);
  if (!m) return null;
  const amt = Number(m[1]);
  if (!Number.isFinite(amt) || amt <= 0) return null;
  const per = price / amt;
  const unit = m[2].toLowerCase();
  if (unit === "ml" || unit === "g" || unit === "gm" || unit === "gram") return `₹${per.toFixed(1)} / ${unit === "gm" || unit === "gram" ? "g" : unit}`;
  return null;
}

export default function CompareClient({ ids, products }: { ids: string[]; products: Array<Record<string, unknown>> }) {
  const { clear } = useCompare();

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
          {products.map((p, idx) => {
            const id = String(p.id);
            const price = typeof p.price === "string" ? p.price : p.price != null ? String(p.price) : null;
            const imageUrl = (typeof p.realImageUrl === "string" && p.realImageUrl) || (typeof p.imageUrl === "string" ? p.imageUrl : null);
            const title = String(p.title ?? "");
            const goodFor = typeof p.goodFor === "string" ? p.goodFor : null;
            const skipIf = typeof p.skipIf === "string" ? p.skipIf : null;
            const storeName = typeof p.storeName === "string" ? p.storeName : null;
            const url = typeof p.url === "string" ? p.url : null;
            const variant = typeof p.variant === "string" ? p.variant : null;
            const quantity = typeof p.quantity === "string" ? p.quantity : null;
            const desc = typeof p.description === "string" ? p.description : null;
            const valueLabel = parseValue(price, quantity);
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
                  {variant && (
                    <span className="op-compare-meta">
                      <Tag size={11} /> {variant}
                    </span>
                  )}
                  {quantity && (
                    <span className="op-compare-meta">
                      <Layers size={11} /> {quantity}
                      {valueLabel ? ` · ${valueLabel}` : ""}
                    </span>
                  )}
                  {price && (
                    <span className="op-compare-price" data-diff={uniquePrice ? "true" : "false"}>
                      {formatPrice(price)}
                    </span>
                  )}
                  {storeName && <span className="op-compare-store">{storeName}</span>}

                  <div className="op-compare-specs">
                    <div className="op-compare-spec-row">
                      <span className="op-compare-spec-k">Variant</span>
                      <span className="op-compare-spec-v" data-empty={!variant ? "true" : "false"}>{variant ?? "—"}</span>
                    </div>
                    <div className="op-compare-spec-row">
                      <span className="op-compare-spec-k">Size</span>
                      <span className="op-compare-spec-v" data-empty={!quantity ? "true" : "false"}>{quantity ?? "—"}</span>
                    </div>
                    <div className="op-compare-spec-row">
                      <span className="op-compare-spec-k">Price</span>
                      <span className="op-compare-spec-v op-compare-spec-v--price" data-diff={uniquePrice && idx === 0 ? "cheap" : undefined}>{price ? formatPrice(price) : "—"}</span>
                    </div>
                  </div>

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

                  {desc && <p className="op-compare-desc">{desc}</p>}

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

      {products.length >= 2 && (
        <div className="op-compare-diff">
          <h2 className="op-compare-diff-title">
            <Scale size={14} /> Quick diff
          </h2>
          <div className="op-compare-diff-grid" style={{ gridTemplateColumns: `120px repeat(${products.length}, 1fr)` }}>
            <span className="op-compare-diff-k">Cheapest</span>
            {(() => {
              const cheapest = prices
                .map((v, i) => ({ v: v ? Number(v) : Infinity, i }))
                .sort((a, b) => a.v - b.v)[0]?.i;
              return products.map((_, i) => (
                <span key={i} className="op-compare-diff-v" data-hi={i === cheapest ? "true" : "false"}>
                  {i === cheapest && prices[i] ? "Lowest price" : "—"}
                </span>
              ));
            })()}
            <span className="op-compare-diff-k">Variant diff</span>
            {variants.map((v, i) => (
              <span key={i} className="op-compare-diff-v" data-diff={uniqueVariant && !!v ? "true" : "false"}>
                {v ?? "—"}
              </span>
            ))}
            <span className="op-compare-diff-k">Size</span>
            {quantities.map((q, i) => (
              <span key={i} className="op-compare-diff-v">
                {q ?? "—"}
              </span>
            ))}
          </div>
          <p className="op-compare-diff-hint">Tip: Creator added variant + quantity so you can spot difference without rewatching.</p>
        </div>
      )}

      <div className="op-compare-tip">Tip: Add up to 3 from product pages. Creator ka &ldquo;Good for / Skip if&rdquo; har product pe alag hota hai — compare tabhi useful.</div>
    </div>
  );
}
