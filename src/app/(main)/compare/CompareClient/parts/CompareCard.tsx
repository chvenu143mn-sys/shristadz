import Link from "next/link";
import { Package, ArrowUpRight, Tag, Layers } from "lucide-react";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { formatPrice } from "@/utils/format";
import { parseValue } from "../lib/parseValue";

type CompareCardProps = {
  product: Record<string, unknown>;
  index: number;
  uniquePrice: boolean;
};

export function CompareCard({ product: p, index: idx, uniquePrice }: CompareCardProps) {
  const id = String(p.id);
  const price = typeof p.price === "string" ? p.price : p.price != null ? String(p.price) : null;
  const imageUrl = (typeof p.realImageUrl === "string" && p.realImageUrl) || (typeof p.imageUrl === "string" ? p.imageUrl : null);
  const title = String(p.title ?? "");
  const goodFor = typeof p.goodFor === "string" ? p.goodFor : null;
  const skipIf = typeof p.skipIf === "string" ? p.skipIf : null;
  const storeName = typeof p.storeName === "string" ? p.storeName : null;
  const url = typeof p.url === "string" ? p.url : null;
  const variant = typeof p.variant === "string" ? p.variant : null;
  const quantity = typeof p.quantity === "string" ? p.quantity : null;
  const desc = typeof p.description === "string" ? p.description : null;
  const valueLabel = parseValue(price, quantity);
  return (
    <div key={id} className="op-compare-card">
      <div className="op-compare-img">
        {imageUrl ? (
          <OptimizedImage src={imageUrl} alt={title} aspectRatio="1/1" />
        ) : (
          <Package size={28} style={{ color: "rgba(255,255,255,.48)" }} />
        )}
      </div>
      <div className="op-compare-body">
        <span className="op-compare-title">{title}</span>
        {variant && (
          <span className="op-compare-meta">
            <Tag size={11} /> {variant}
          </span>
        )}
        {quantity && (
          <span className="op-compare-meta">
            <Layers size={11} /> {quantity}
            {valueLabel ? ` · ${valueLabel}` : ""}
          </span>
        )}
        {price && (
          <span className="op-compare-price" data-diff={uniquePrice ? "true" : "false"}>
            {formatPrice(price)}
          </span>
        )}
        {storeName && <span className="op-compare-store">{storeName}</span>}

        <div className="op-compare-specs">
          <div className="op-compare-spec-row">
            <span className="op-compare-spec-k">Variant</span>
            <span className="op-compare-spec-v" data-empty={!variant ? "true" : "false"}>{variant ?? "—"}</span>
          </div>
          <div className="op-compare-spec-row">
            <span className="op-compare-spec-k">Size</span>
            <span className="op-compare-spec-v" data-empty={!quantity ? "true" : "false"}>{quantity ?? "—"}</span>
          </div>
          <div className="op-compare-spec-row">
            <span className="op-compare-spec-k">Price</span>
            <span className="op-compare-spec-v op-compare-spec-v--price" data-diff={uniquePrice && idx === 0 ? "cheap" : undefined}>{price ? formatPrice(price) : "—"}</span>
          </div>
        </div>

        <div className="op-compare-verdict">
          {goodFor && (
            <p>
              <strong>Good for:</strong> {goodFor}
            </p>
          )}
          {skipIf && (
            <p>
              <strong>Skip if:</strong> {skipIf}
            </p>
          )}
          {!goodFor && !skipIf && <span className="op-compare-verdict-empty">No verdict yet — check video</span>}
        </div>

        {desc && <p className="op-compare-desc">{desc}</p>}

        {url && (
          <a
            href={`/api/r/affiliate?to=${encodeURIComponent(url)}&productId=${encodeURIComponent(id)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="op-btn-shop"
          >
            Shop <ArrowUpRight size={14} />
          </a>
        )}
        <Link href={`/product/${id}`} className="op-btn-view">
          View
        </Link>
      </div>
    </div>
  );
}
