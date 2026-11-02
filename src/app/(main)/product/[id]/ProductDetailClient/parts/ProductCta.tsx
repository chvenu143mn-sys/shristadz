"use client";

import type { Dispatch, SetStateAction } from "react";
import { ArrowUpRight, ShieldCheck, Bell, BellRing } from "lucide-react";
import { openStoreLink } from "@/lib/open-store";
import { isAllowedProductUrl } from "@/lib/product-url";
import type { ProductDetailProduct } from "@/features/products/productDetail";

type ProductCtaProps = {
  product: ProductDetailProduct;
  storeApproved: boolean;
  linkChecked: string | null;
  alertDone: boolean;
  alertBusy: boolean;
  setAlertDone: Dispatch<SetStateAction<boolean>>;
  setAlertBusy: Dispatch<SetStateAction<boolean>>;
  toast: (message: string) => void;
};

export function ProductCta({
  product,
  storeApproved,
  linkChecked,
  alertDone,
  alertBusy,
  setAlertDone,
  setAlertBusy,
  toast,
}: ProductCtaProps) {
  return (
    <>
      {product.url && product.store && storeApproved && (
        <div className="pd-cta-wrap">
          <button
            type="button"
            onClick={() => openStoreLink(product.url, product.id)}
            className="pd-btn-primary"
          >
            {product.store.ctaLabel}
            <ArrowUpRight size={16} strokeWidth={1.75} />
          </button>
          <p className="pd-cta-sub">
            You&rsquo;ll complete your order on <strong>{product.store.domain}</strong>
            {linkChecked && (
              <span className="pd-cta-badge">
                <ShieldCheck size={11} strokeWidth={1.75} />
                {linkChecked}
              </span>
            )}
          </p>
          <div className="pd-cta-actions">
            <button
              type="button"
              disabled={alertDone || alertBusy}
              onClick={async () => {
                if (alertDone) return;
                setAlertBusy(true);
                try {
                  const res = await fetch("/api/alerts", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ productId: product.id, targetPrice: product.price }),
                  });
                  if (res.status === 401) {
                    toast("Sign in to set a price alert");
                    return;
                  }
                  if (res.ok) {
                    setAlertDone(true);
                    toast("Price alert set. We'll notify you on a price drop.");
                  } else toast("Alert failed");
                } finally {
                  setAlertBusy(false);
                }
              }}
              className={`pd-btn-secondary ${alertDone ? "pd-btn-secondary--active" : ""}`}
              style={alertDone ? { opacity: 1, background: "#18191F", color: "rgba(255,255,255,.48)", borderColor: "rgba(255,255,255,.08)" } : undefined}
            >
              {alertDone ? <BellRing size={14} /> : <Bell size={14} />}
              {alertDone ? "Alert set" : alertBusy ? "..." : "Price drop alert"}
            </button>
          </div>
        </div>
      )}

      {product.url && product.store && !storeApproved && (
        <div className="pd-cta-wrap">
          <p className="pd-notice">
            <ShieldCheck size={14} strokeWidth={1.75} />
            <span>This seller hasn&rsquo;t been reviewed yet. Check prices and delivery details on their site before ordering.</span>
          </p>
          {isAllowedProductUrl(product.url) && (
            <button
              type="button"
              onClick={() => openStoreLink(product.url, product.id)}
              className="pd-btn-secondary"
            >
              Visit {product.store.domain}
              <ArrowUpRight size={14} strokeWidth={1.75} />
            </button>
          )}
          <p className="pd-cta-sub">
            Link takes you to <strong>{product.store.domain}</strong>
          </p>
        </div>
      )}
    </>
  );
}
