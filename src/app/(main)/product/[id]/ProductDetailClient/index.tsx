"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ProductDetail } from "@/features/products/productDetail";
import { checkedLabel, disclosureLabel } from "@/lib/product-url.shared";
import { useFollow } from "@/hooks/useFollow";
import { useBack } from "@/hooks/useBack";
import { useToast } from "@/lib/ui/Toast";
import { ProductHero } from "./parts/ProductHero";
import { ProductHead } from "./parts/ProductHead";
import { ProductCta } from "./parts/ProductCta";
import { ProductVideo } from "./parts/ProductVideo";
import { ProductSiblings } from "./parts/ProductSiblings";
import { ProductFooter } from "./parts/ProductFooter";
import "@/features/product/product.css";

export function ProductDetailClient({ detail }: { detail: ProductDetail }) {
  const { video, creator } = detail;
  const router = useRouter();
  const goBack = useBack();
  const { following, toggle, isOwn, busy } = useFollow(creator?.id);
  const [alertDone, setAlertDone] = useState(false);
  const [alertBusy, setAlertBusy] = useState(false);
  const { toast } = useToast();

  const products = [detail.product, ...detail.siblings.filter((s) => s.id !== detail.product.id)];
  const [activeIdx, setActiveIdx] = useState(0);
  const product = products[activeIdx] ?? detail.product;

  const imageSrc = product.imageUrl ?? product.realImageUrl ?? video?.thumbnailUrl ?? null;
  const heroImage = product.imageUrl ?? null;
  const realImage = product.realImageUrl ?? null;

  const nonAffiliateDisclosure =
    video?.disclosure && !(video.disclosure === "AFFILIATE" && product.isAffiliate)
      ? disclosureLabel(video.disclosure)
      : null;

  const linkChecked = checkedLabel(product.urlCheckedAt);
  const storeApproved = product.store?.approved ?? false;
  const linkUnavailable = product.url && !product.store;

  return (
    <div className="pd-root" role="main">
      <button type="button" onClick={goBack} className="pd-backbtn" aria-label="Back">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M19 12H5" />
          <path d="m12 19-7-7 7-7" />
        </svg>
      </button>
      <div className="pd-shell">
        <div className="pd-col-gallery">
          {products.length > 1 && (
            <div className="pd-product-selector" role="radiogroup" aria-label="Products in this review">
              {products.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={i === activeIdx}
                  onClick={() => setActiveIdx(i)}
                  className={i === activeIdx ? "pd-product-chip pd-product-chip--active" : "pd-product-chip"}
                >
                  <span className="pd-product-chip-label">{p.title.length > 24 ? `${p.title.slice(0, 24)}…` : p.title}</span>
                  {p.price && <span className="pd-product-chip-price">{formatPriceLite(p.price)}</span>}
                </button>
              ))}
            </div>
          )}

          <ProductHero product={product} imageSrc={heroImage ?? imageSrc} />
          {heroImage && realImage && (
            <div className="pd-photo-strip">
              <div className="pd-photo-strip-item">
                <ProductHeroRealImage imageSrc={realImage} title={product.title} />
                <span className="pd-photo-strip-caption">Creator&rsquo;s photo  -  the product they actually reviewed</span>
              </div>
              <div className="pd-photo-strip-item">
                <ProductHero product={product} imageSrc={heroImage} />
                <span className="pd-photo-strip-caption">Official catalogue photo</span>
              </div>
            </div>
          )}
          {!heroImage && realImage && (
            <div className="pd-photo-strip">
              <div className="pd-photo-strip-item">
                <ProductHeroRealImage imageSrc={realImage} title={product.title} />
                <span className="pd-photo-strip-caption">Creator&rsquo;s photo  -  the product they actually reviewed</span>
              </div>
            </div>
          )}
        </div>

        <div className="pd-col-details">
          <ProductHead product={product} nonAffiliateDisclosure={nonAffiliateDisclosure} linkUnavailable={linkUnavailable} />
          <ProductCta
            product={product}
            storeApproved={storeApproved}
            linkChecked={linkChecked}
            alertDone={alertDone}
            alertBusy={alertBusy}
            setAlertDone={setAlertDone}
            setAlertBusy={setAlertBusy}
            toast={toast}
          />
          <ProductVideo video={video} creator={creator} following={following} toggle={toggle} isOwn={isOwn} busy={busy} />
        </div>

        <div className="pd-col-below">
          <ProductSiblings siblings={detail.siblings} activeId={product.id} onSelect={(id) => {
            const idx = products.findIndex((p) => p.id === id);
            if (idx >= 0) setActiveIdx(idx);
            router.replace(`/product/${id}`);
          }} />
          <ProductFooter product={product} />
        </div>
      </div>
    </div>
  );
}

function formatPriceLite(v: string): string {
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? `₹${n.toLocaleString("en-IN")}` : "";
}

function ProductHeroRealImage({ imageSrc, title }: { imageSrc: string | null; title: string }) {
  if (!imageSrc) return null;
  return (
    <div className="pd-hero">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img loading="lazy" decoding="async" src={imageSrc} alt={`Creator's real photo of ${title}`} className="pd-hero-img" />
    </div>
  );
}
