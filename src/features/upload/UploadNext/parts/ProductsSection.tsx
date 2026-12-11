"use client";
import { Tag, Plus, Pencil, Trash2 } from "lucide-react";
import { formatPrice } from "@/utils/format";
import { discountPercent } from "../hooks/pricing";
import type { ProductData } from "../types";
import { colors } from "@/design-system";

export function ProductsSection({
  products,
  onAddProduct,
  onEditProduct,
}: {
  products: ProductData[];
  onAddProduct: () => void;
  onEditProduct: (idx: number) => void;
  onRemoveProduct?: (idx: number) => void;
}) {
  return (
    <section className="up-section">
      <h2 className="up-section-label">Products · {products.length}/3</h2>
      {products.length === 0 ? (
        <p className="up-section-hint">Add up to 3 products to this review.</p>
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>
        {products.map((p, idx) => {
          const discount = discountPercent(p.mrp, p.price);
          return (
            <div key={idx} className="up-productLinked" style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px", border: "1px solid var(--up-line)", borderRadius: "var(--radius-rmd)", background: "var(--up-surface)" }}>
              <span className="up-productThumb" style={{ width: 56, height: 56, borderRadius: "var(--radius-rsm)", overflow: "hidden", background: "var(--up-surface-2)", flex: "none", display: "grid", placeItems: "center" }}>
                {p.imageUrl || p.realImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img loading="lazy" decoding="async" src={p.realImageUrl || p.imageUrl || ""} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : (
                  <Tag size={20} strokeWidth={1.75} />
                )}
              </span>
              <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                <span className="up-productName" style={{ fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.title}</span>
                <span style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", fontSize: 12 }}>
                  {p.price ? <span style={{ fontWeight: 700 }}>{formatPrice(p.price)}</span> : null}
                  {p.mrp && discount != null ? <s style={{ color: "var(--up-ink-3)", fontSize: 11 }}>{formatPrice(p.mrp)}</s> : null}
                  {discount != null ? <span style={{ color: colors.accent, fontWeight: 700, fontSize: 11 }}>{discount}% OFF</span> : null}
                  {p.couponCode ? <span style={{ border: "1px dashed var(--color-line-strong)", padding: "1px 6px", borderRadius: "var(--radius-full)", fontSize: 11 }}>{p.couponCode}</span> : null}
                </span>
              </span>
              <span style={{ display: "flex", gap: 6, flex: "none" }}>
                <button type="button" onClick={() => onEditProduct(idx)} className="up-btn up-btn--secondary" style={{ height: 32, padding: "0 10px", fontSize: 12 }}>
                  <Pencil size={12} strokeWidth={1.75} /> Edit
                </button>
              </span>
            </div>
          );
        })}
        {products.length < 3 && (
          <button type="button" onClick={onAddProduct} className="up-card up-card--dashed up-card--hover" style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "14px", cursor: "pointer", textAlign: "left", border: "1px dashed var(--up-line)", borderRadius: "var(--radius-rmd)" }}>
            <span className="up-iconCircle" style={{ width: 40, height: 40, display: "grid", placeItems: "center", borderRadius: "var(--radius-full)", background: "var(--up-surface-2)", flex: "none" }}>
              <Plus size={18} strokeWidth={1.75} />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: "var(--up-ink)" }}>{products.length === 0 ? "Link product" : "Add another product"}</span>
              {products.length === 0 ? <span style={{ display: "block", fontSize: 11, color: "var(--up-ink-3)", marginTop: 2 }}>Approved stores only.</span> : null}
            </span>
          </button>
        )}
        {products.length === 3 ? <p className="up-section-hint" style={{ margin: 0, textAlign: "center" }}>Maximum 3 products.</p> : null}
      </div>
    </section>
  );
}
