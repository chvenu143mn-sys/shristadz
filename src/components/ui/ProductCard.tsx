import { destinationDomain, isAllowedProductUrl } from "@/lib/product-url";
import { cn } from "@/utils/cn";
import { OptimizedImage } from "./OptimizedImage";
import { Card } from "./Card";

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
      <div className="flex flex-col gap-2 p-4">
        <h3 className="line-clamp-2 text-title text-ink">{name}</h3>
        <p className="text-body font-semibold text-ink">{price}</p>
        {destination && href && (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center justify-center rounded-rmd border border-line bg-surface px-4 text-label font-semibold text-ink transition-colors duration-state ease-calm hover:bg-surface-2 active:scale-[0.98]"
          >
            Shop now
          </a>
        )}
        {destination && (
          <p className="text-micro text-ink-3">
            You&rsquo;ll complete your order on <span className="text-ink-2">{destination}</span>
          </p>
        )}
      </div>
    </Card>
  );
}
