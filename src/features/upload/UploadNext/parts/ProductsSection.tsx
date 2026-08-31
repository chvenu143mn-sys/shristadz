"use client";
import { Tag, Plus, ChevronDown, Pencil } from "lucide-react";
import { formatPrice } from "@/utils/format";
import { discountPercent } from "../hooks/pricing";
import type { ProductData } from "../types";

export function ProductsSection({
  products,
  onAddProduct,
  onEditProduct,
}: {
  products: ProductData[];
  onAddProduct: () => void;
  onEditProduct: (idx: number) => void;
}) {
  return (
    <section className="up-section">
      <h2 className="up-section-label">Link products · {products.length}/3</h2>
      <p className="up-section-hint">Add up to 3 products so viewers can compare. Each product needs its own verdict and your photo.</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {products.map((p, idx) => {
          const discount = discountPercent(p.mrp, p.price);
          return (
            <button key={idx} type="button" onClick={() => onEditProduct(idx)} className="up-productLinked">
              <span className="up-productThumb">
                {p.imageUrl || p.realImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.imageUrl || p.realImageUrl || ""} alt="" />
                ) : (
                  <Tag size={16} strokeWidth={1.75} />
                )}
              </span>
              <span className="up-productMeta">
                <span className="up-productName">{p.title}</span>
                <span className="up-productPrice">
                  {p.price ? formatPrice(p.price) : "Price in video"}
                  {discount != null ? ` · ${discount}% off` : ""}
                  {p.couponCode ? ` · ${p.couponCode}` : ""}
                  {p.variant ? ` · ${p.variant}` : ""}
                  {p.quantity ? ` · ${p.quantity}` : ""}
                  {p.storeName ? ` · ${p.storeName}` : ""}
                </span>
                <span className="up-productCheck">
                  {p.goodFor ? `Good for: ${p.goodFor}` : "No verdict yet"} {p.skipIf ? `· Skip if: ${p.skipIf}` : ""}
                </span>
              </span>
              <span className="up-chevron">
                <Pencil size={12} strokeWidth={1.75} />
                <span style={{ fontSize: 12, marginLeft: 4 }}>Edit</span>
              </span>
            </button>
          );
        })}
        {products.length < 3 && (
          <button type="button" onClick={onAddProduct} className="up-card up-card--dashed up-card--hover" style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "14px 14px", cursor: "pointer", textAlign: "left" }}>
            <span className="up-iconCircle" style={{ width: 40, height: 40 }}>
              <Plus size={18} strokeWidth={1.75} />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: "var(--up-ink)" }}>{products.length === 0 ? "Link the product you reviewed" : "Add another product to compare"}</span>
              <span style={{ display: "block", fontSize: 11, color: "var(--up-ink-3)", marginTop: 2 }}>Approved stores only — link is checked. Max 3 for clean compare.</span>
            </span>
            <span className="up-chevron">
              <ChevronDown size={16} strokeWidth={1.75} style={{ transform: "rotate(-90deg)" }} />
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
