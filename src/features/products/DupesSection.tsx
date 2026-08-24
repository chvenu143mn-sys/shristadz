"use client";

/* eslint-disable react-hooks/set-state-in-effect -- fetch→state sync */

import { useEffect, useState } from "react";
import Link from "next/link";
import { Package } from "lucide-react";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { formatPrice } from "@/utils/format";

type Dupe = {
  id: string;
  title: string;
  price: string;
  imageUrl: string | null;
};

export function DupesSection({ productId, currentPrice }: { productId: string; currentPrice: string }) {
  const [dupes, setDupes] = useState<Dupe[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    const priceNum = parseFloat(String(currentPrice).replace(/[^0-9.]/g, ""));
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setDupes([]);
      return;
    }
    fetch(`/api/products/${encodeURIComponent(productId)}/dupes`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { dupes: [] }))
      .then((json) => {
        if (!cancelled) setDupes(Array.isArray(json.dupes) ? json.dupes : []);
      })
      .catch(() => {
        if (!cancelled) setDupes([]);
      });
    return () => {
      cancelled = true;
    };
  }, [productId, currentPrice]);

  if (!dupes || dupes.length === 0) return null;

  const priceLabel = formatPrice(currentPrice);

  return (
    <div className="mt-6">
      <div className="px-4">
        <h2 className="text-label font-semibold text-ink-2">Similar under {priceLabel}</h2>
        <p className="mt-0.5 text-caption text-ink-3">Same vibe, kam daam — dupe-worthy alternatives</p>
      </div>
      <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto px-4 pb-2">
        {dupes.map((d) => (
          <Link
            key={d.id}
            href={`/product/${d.id}`}
            className="relative w-32 shrink-0 overflow-hidden rounded-rmd border border-line bg-surface transition-colors duration-state ease-calm hover:bg-surface-2"
          >
            <span className="absolute left-1.5 top-1.5 z-10 rounded-full bg-accent px-1.5 py-0.5 text-micro font-semibold leading-none text-accent-ink">
              Dupe
            </span>
            <div className="aspect-square w-full bg-surface-2">
              {d.imageUrl ? (
                <OptimizedImage src={d.imageUrl} alt="" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-ink-3">
                  <Package size={20} strokeWidth={1.5} aria-hidden />
                </div>
              )}
            </div>
            <div className="p-2">
              <p className="truncate text-micro font-medium text-ink">{d.title}</p>
              {d.price && (
                <p className="mt-0.5 text-micro font-semibold tabular-nums text-ink-2">{formatPrice(d.price)}</p>
              )}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
