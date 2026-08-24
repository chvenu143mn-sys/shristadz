"use client";

import Link from "next/link";
import { Package, ArrowUpRight, Trash2 } from "lucide-react";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { formatPrice } from "@/utils/format";
import { useCompare } from "@/features/products/compareStore";

export default function CompareClient({ ids, products }: { ids: string[]; products: Array<Record<string, unknown>> }) {
  const { clear } = useCompare();

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <div className="px-4 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-title font-bold text-ink">Compare karo · Side-by-side</h1>
            <p className="mt-1 text-caption text-ink-3">{products.length} products · Sab saath me dekho, phir decide karo</p>
          </div>
          <button
            type="button"
            onClick={clear}
            className="flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-micro font-semibold text-ink-2 hover:bg-surface"
          >
            <Trash2 size={14} /> Clear
          </button>
        </div>
      </div>

      <div className="mt-6 overflow-x-auto px-4 pb-4">
        <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${products.length}, minmax(220px, 1fr))` }}>
          {products.map((p) => {
            const id = String(p.id);
            const price = typeof p.price === "string" ? p.price : p.price != null ? String(p.price) : null;
            const imageUrl = typeof p.imageUrl === "string" ? p.imageUrl : null;
            const title = String(p.title ?? "");
            const goodFor = typeof p.goodFor === "string" ? p.goodFor : null;
            const skipIf = typeof p.skipIf === "string" ? p.skipIf : null;
            const storeName = typeof p.storeName === "string" ? p.storeName : null;
            const url = typeof p.url === "string" ? p.url : null;
            return (
              <div key={id} className="overflow-hidden rounded-rmd border border-line bg-surface">
                <div className="aspect-square w-full bg-surface-2">
                  {imageUrl ? <OptimizedImage src={imageUrl} alt={title} aspectRatio="1/1" /> : <div className="flex h-full w-full items-center justify-center text-ink-3"><Package size={28} /></div>}
                </div>
                <div className="p-3">
                  <p className="line-clamp-2 text-label font-semibold leading-snug text-ink">{title}</p>
                  {price && <p className="mt-1 text-body font-bold tabular-nums text-ink">{formatPrice(price)}</p>}
                  {storeName && <p className="mt-0.5 text-caption text-ink-3">{storeName}</p>}
                  <div className="mt-3 space-y-1.5 rounded-rmd bg-surface-2 p-2.5">
                    {goodFor && <p className="text-micro leading-snug text-ink-2"><span className="font-semibold text-ink">Good for:</span> {goodFor}</p>}
                    {skipIf && <p className="text-micro leading-snug text-ink-2"><span className="font-semibold text-ink">Skip if:</span> {skipIf}</p>}
                    {!goodFor && !skipIf && <p className="text-micro text-ink-3">No verdict yet — check video</p>}
                  </div>
                  {url && (
                    <a href={url} target="_blank" rel="noopener noreferrer" className="mt-3 flex h-9 items-center justify-center gap-1.5 rounded-rmd bg-ink text-micro font-semibold text-bg">
                      Shop <ArrowUpRight size={14} />
                    </a>
                  )}
                  <Link href={`/product/${id}`} className="mt-2 flex h-9 items-center justify-center rounded-rmd border border-line text-micro font-semibold text-ink hover:bg-surface-2">
                    View
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mx-4 mt-2 rounded-rmd bg-surface-2 p-3.5 text-caption leading-relaxed text-ink-3">
        Tip: Long-press product card on discovery to add to compare. Max 3 products — kam me zyada clarity.
      </div>
    </main>
  );
}
