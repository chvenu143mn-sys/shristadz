import { destinationDomain, isAllowedProductUrl } from "@/lib/product-url";
import { cn } from "@/utils/cn";
import { OptimizedImage } from "./OptimizedImage";
import { Card } from "./Card";
import "@/features/ui/ui.css";

type ProductCardProps = {
  image: string;
  name: string;
  price: string;
  href?: string;
  className?: string;
};

export function ProductCard({ image, name, price, href, className }: ProductCardProps) {
  const destination = href && isAllowedProductUrl(href) ? destinationDomain(href) : null;
  return (
    <Card className={cn("overflow-hidden", className)}>
      <OptimizedImage src={image} alt={name} aspectRatio="1 / 1" />
      <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: 16 }}>
        <h3 style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", fontSize: 17, fontWeight: 600, color: "#F4F5F7" }}>{name}</h3>
        <p style={{ fontSize: 15, fontWeight: 600, color: "#F4F5F7" }}>{price}</p>
        {destination && href && (
          <a href={href} target="_blank" rel="noopener noreferrer" className="ui-product-cta">
            Shop now
          </a>
        )}
        {destination && (
          <p style={{ fontSize: 11, color: "rgba(244,245,247,.46)" }}>
            You&rsquo;ll complete your order on <span style={{ color: "rgba(244,245,247,.72)" }}>{destination}</span>
          </p>
        )}
      </div>
    </Card>
  );
}
