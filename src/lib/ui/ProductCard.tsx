"use client";

import { destinationDomain, isAllowedProductUrl } from "@/lib/product-url";
import { openStoreLink } from "@/lib/open-store";
import { cn } from "@/utils/cn";
import { OptimizedImage } from "./OptimizedImage";
import { ContextMenu } from "@/components/native/ContextMenu";
import { Card } from "./Card";
import "@/features/ui/ui.css";
import { colors } from "@/design-system";

type ProductCardProps = {
  image: string;
  name: string;
  price: string;
  href?: string;
  className?: string;
};

export function ProductCard({ image, name, price, href, className }: ProductCardProps) {
  const destination = href && isAllowedProductUrl(href) ? destinationDomain(href) : null;
  const link = href && destination ? href : null;
  return (
    <ContextMenu
      label={`Options for ${name}`}
      actions={[
        ...(link
          ? [
              { label: "Open in store", onSelect: () => openStoreLink(link) },
              {
                label: "Copy link",
                onSelect: () => {
                  try {
                    void navigator.clipboard?.writeText(link);
                  } catch {
                    return;
                  }
                },
              },
            ]
          : []),
      ]}
    >
    <Card className={cn("overflow-hidden", className)}>
      <OptimizedImage src={image} alt={name} aspectRatio="1 / 1" />
      <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: 16 }}>
        <h3 style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", fontSize: 17, fontWeight: 600, color: colors.ink }}>{name}</h3>
        <p style={{ fontSize: 15, fontWeight: 600, color: colors.ink }}>{price}</p>
        {destination && href && (
          <button type="button" onClick={() => openStoreLink(href)} className="ui-product-cta">
            Shop
          </button>
        )}
        {destination && (
          <p style={{ fontSize: 11, color: "rgba(255,255,255,.48)" }}>
            You&rsquo;ll complete your order on <span style={{ color: "rgba(255,255,255,.72)" }}>{destination}</span>
          </p>
        )}
      </div>
    </Card>
    </ContextMenu>
  );
}
