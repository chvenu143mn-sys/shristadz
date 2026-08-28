"use client";

import { useState } from "react";
import type { ProductDetail } from "@/features/products/productDetail";
import { checkedLabel, disclosureLabel } from "@/lib/product-url";
import { useFollow } from "@/hooks/useFollow";
import { useToast } from "@/components/ui/Toast";
import { useCompare } from "@/features/products/compareStore";
import { ProductHero } from "./parts/ProductHero";
import { ProductHead } from "./parts/ProductHead";
import { ProductCta } from "./parts/ProductCta";
import { ProductVideo } from "./parts/ProductVideo";
import { ProductSiblings } from "./parts/ProductSiblings";
import { ProductFooter } from "./parts/ProductFooter";
import "@/features/product/product.css";

export function ProductDetailClient({ detail }: { detail: ProductDetail }) {
  const { product, video, creator, siblings } = detail;
  const { following, toggle, isOwn, busy } = useFollow(creator?.id);
  const [reportOpen, setReportOpen] = useState(false);
  const [alertDone, setAlertDone] = useState(false);
  const [alertBusy, setAlertBusy] = useState(false);
  const { toast } = useToast();
  const { has: inCompare, toggle: toggleCompare, count: compareCount } = useCompare();

  const imageSrc = product.imageUrl ?? video?.thumbnailUrl ?? null;

  const nonAffiliateDisclosure =
    video?.disclosure && !(video.disclosure === "AFFILIATE" && product.isAffiliate)
      ? disclosureLabel(video.disclosure)
      : null;

  const linkChecked = checkedLabel(product.urlCheckedAt);
  const storeApproved = product.store?.approved ?? false;
  const linkUnavailable = product.url && !product.store;

  return (
    <div className="pd-root">
      <div className="pd-shell">
        <ProductHero product={product} imageSrc={imageSrc} />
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
          inCompare={inCompare}
          toggleCompare={toggleCompare}
          compareCount={compareCount}
        />
        <ProductVideo video={video} creator={creator} following={following} toggle={toggle} isOwn={isOwn} busy={busy} />
        <ProductSiblings siblings={siblings} />
        <ProductFooter product={product} reportOpen={reportOpen} setReportOpen={setReportOpen} />
      </div>
    </div>
  );
}
