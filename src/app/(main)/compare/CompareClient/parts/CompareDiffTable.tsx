import { Scale } from "lucide-react";

type CompareDiffTableProps = {
  products: Array<Record<string, unknown>>;
  prices: Array<string | null>;
  variants: Array<string | null>;
  quantities: Array<string | null>;
  uniqueVariant: boolean;
  diffOnly?: boolean;
  onDiffOnlyChange?: (v: boolean) => void;
};

export function CompareDiffTable({ products, prices, variants, quantities, uniqueVariant, diffOnly = false, onDiffOnlyChange }: CompareDiffTableProps) {
  const uniquePrice = new Set(prices.filter(Boolean)).size > 1;
  const uniqueQty = new Set(quantities.filter(Boolean)).size > 1;
  return (
    <div className="op-compare-diff">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <h2 className="op-compare-diff-title">
          <Scale size={14} /> Quick diff
        </h2>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 600, color: "var(--op-ink-2, rgba(255,255,255,.72))", cursor: "pointer", minHeight: 44 }}>
          <input
            type="checkbox"
            checked={diffOnly}
            onChange={(e) => onDiffOnlyChange?.(e.target.checked)}
            style={{ width: 16, height: 16, accentColor: "#FF6A00" }}
          />
          Differences only
        </label>
      </div>
      <div className="op-compare-diff-grid" style={{ gridTemplateColumns: `120px repeat(${products.length}, 1fr)` }}>
        {(!diffOnly || uniquePrice) && (
          <>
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
          </>
        )}
        {(!diffOnly || uniqueVariant) && (
          <>
            <span className="op-compare-diff-k">Variant diff</span>
            {variants.map((v, i) => (
              <span key={i} className="op-compare-diff-v" data-diff={uniqueVariant && !!v ? "true" : "false"}>
                {v ?? "—"}
              </span>
            ))}
          </>
        )}
        {(!diffOnly || uniqueQty) && (
          <>
            <span className="op-compare-diff-k">Size</span>
            {quantities.map((q, i) => (
              <span key={i} className="op-compare-diff-v">
                {q ?? "—"}
              </span>
            ))}
          </>
        )}
      </div>
      <p className="op-compare-diff-hint">Tip: Creator added variant + quantity so you can spot difference without rewatching.</p>
    </div>
  );
}
