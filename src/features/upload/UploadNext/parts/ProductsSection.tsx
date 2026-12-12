"use client";
import { Tag, Plus, X } from "lucide-react";
import { formatPrice } from "@/utils/format";
import { discountPercent } from "../hooks/pricing";
import type { ProductData } from "../types";

export function ProductsSection({
  products,
  onAddProduct,
  onEditProduct,
  onRemoveProduct,
}: {
  products: ProductData[];
  onAddProduct: () => void;
  onEditProduct: (idx: number) => void;
  onRemoveProduct?: (idx: number) => void;
}) {
  return (
    <section className="up-section">
      <div className="up-section-head">
        <h2 className="up-section-label">Tagged products</h2>
        <span className="up-section-count">{products.length}/3</span>
      </div>
      {products.length === 0 ? <p className="up-section-hint">Add up to 3 products to this review.</p> : null}

      {products.length > 0 ? (
        <ul className="up-tagged">
          {products.map((p, idx) => {
            const discount = discountPercent(p.mrp, p.price);
            return (
              <li key={idx}>
                <span className="up-tagged__img">
                  {p.imageUrl || p.realImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img loading="lazy" decoding="async" src={p.realImageUrl || p.imageUrl || ""} alt="" />
                  ) : (
                    <Tag size={15} strokeWidth={1.75} aria-hidden />
                  )}
                </span>
                <button type="button" className="up-tagged__id" onClick={() => onEditProduct(idx)}>
                  <b>{p.title}</b>
                  <span>
                    {p.price ? formatPrice(p.price) : "No price"}
                    {p.mrp && discount != null ? ` · ${discount}% off` : ""}
                    {p.couponCode ? ` · ${p.couponCode}` : ""}
                  </span>
                  <em>Edit details</em>
                </button>
                {onRemoveProduct ? (
                  <button
                    type="button"
                    className="up-tagged__x"
                    onClick={() => onRemoveProduct(idx)}
                    aria-label={`Remove ${p.title}`}
                  >
                    <X size={11} strokeWidth={2.4} aria-hidden />
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      {products.length < 3 ? (
        <button type="button" onClick={onAddProduct} className="up-add">
          <Plus size={13} strokeWidth={2.2} aria-hidden />
          {products.length === 0 ? "Link a product" : "Add another product"}
        </button>
      ) : (
        <p className="up-hint">Maximum 3 products per review.</p>
      )}
    </section>
  );
}
