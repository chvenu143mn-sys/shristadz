import { Scale } from "lucide-react";

type CompareDiffTableProps = {
  products: Array<Record<string, unknown>>;
  prices: Array<string | null>;
  variants: Array<string | null>;
  quantities: Array<string | null>;
  uniqueVariant: boolean;
};

export function CompareDiffTable({ products, prices, variants, quantities, uniqueVariant }: CompareDiffTableProps) {
  return (
    <div className="op-compare-diff">
      <h2 className="op-compare-diff-title">
        <Scale size={14} /> Quick diff
      </h2>
      <div className="op-compare-diff-grid" style={{ gridTemplateColumns: `120px repeat(${products.length}, 1fr)` }}>
        <span className="op-compare-diff-k">Cheapest</span>
        {(() => {
          const cheapest = prices
            .map((v, i) => {
              const n = v ? Number(v) : NaN;
              return { v: Number.isFinite(n) ? n : Infinity, i };
            })
            .sort((a, b) => a.v - b.v)[0]?.i;
          return products.map((_, i) => (
            <span key={i} className="op-compare-diff-v" data-hi={i === cheapest ? "true" : "false"}>
              {i === cheapest && prices[i] ? "Lowest price" : "—"}
            </span>
          ));
        })()}
        <span className="op-compare-diff-k">Variant diff</span>
        {variants.map((v, i) => (
          <span key={i} className="op-compare-diff-v" data-diff={uniqueVariant && !!v ? "true" : "false"}>
            {v ?? "—"}
          </span>
        ))}
        <span className="op-compare-diff-k">Size</span>
        {quantities.map((q, i) => (
          <span key={i} className="op-compare-diff-v">
            {q ?? "—"}
          </span>
        ))}
      </div>
      <p className="op-compare-diff-hint">Tip: Creator added variant + quantity so you can spot difference without rewatching.</p>
    </div>
  );
}
