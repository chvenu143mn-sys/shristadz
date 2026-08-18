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
  return (
    <Card className={cn("overflow-hidden", className)}>
      <OptimizedImage src={image} alt={name} aspectRatio="1 / 1" />
      <div className="flex flex-col gap-2 p-4">
        <h3 className="line-clamp-2 text-title text-ink">{name}</h3>
        <p className="text-body font-semibold text-ink">{price}</p>
        {href && (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center justify-center rounded-rmd border border-line bg-surface px-4 text-label font-semibold text-ink transition-colors duration-state ease-calm hover:bg-surface-2 active:scale-[0.98]"
          >
            Shop now
          </a>
        )}
      </div>
    </Card>
  );
}