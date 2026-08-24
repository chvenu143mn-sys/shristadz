"use client";

import Link from "next/link";
import { Scale, X } from "lucide-react";
import { useCompare } from "@/features/products/compareStore";

export function CompareTray() {
  const { ids, count, clear } = useCompare();
  if (count === 0) return null;
  const href = `/compare?ids=${ids.map(encodeURIComponent).join(",")}`;
  return (
    <div className="fixed inset-x-0 bottom-[76px] z-30 flex justify-center px-4 pb-2 md:bottom-4">
      <div className="flex items-center gap-3 rounded-full border border-line bg-surface px-3 py-2 shadow-lg">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-bg">
          <Scale size={14} />
        </span>
        <span className="text-label font-semibold text-ink tabular-nums">Compare ({count}/3)</span>
        <Link href={href} className="rounded-full bg-accent px-3 py-1.5 text-micro font-semibold text-accent-ink">
          View
        </Link>
        <button type="button" onClick={clear} aria-label="Clear compare" className="flex h-7 w-7 items-center justify-center rounded-full text-ink-3 hover:bg-surface-2">
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
