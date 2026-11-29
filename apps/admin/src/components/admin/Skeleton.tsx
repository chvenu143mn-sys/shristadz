import { cn } from "@/utils/cn";

type SkeletonProps = {
  className?: string;
};

/**
 * Decorative loading block. The wrapper components below announce the load to
 * assistive tech; a bare Skeleton is visual only, so pass `className` sizing
 * that matches the content it stands in for.
 */
export function Skeleton({ className }: SkeletonProps) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-rsm bg-surface-2", className)} />;
}

type LoadingRegionProps = {
  label: string;
  className?: string;
  children: React.ReactNode;
};

/**
 * Every admin page used to render `<p>Loading users…</p>` while its fetch was
 * in flight: no shape, no skeleton, and a line of text that flashes on fast
 * connections. The region keeps the announcement (screen readers still need
 * to know something is loading) and drops the visible paragraph.
 */
function LoadingRegion({ label, className, children }: LoadingRegionProps) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="flex flex-col gap-2">
        {children}
      </div>
    </div>
  );
}

type SkeletonRowsProps = {
  label: string;
  rows?: number;
  /** Tighter rhythm for cards nested inside a page section. */
  compact?: boolean;
  className?: string;
};

/** Table/list pages: a header strip plus row-shaped blocks. */
export function SkeletonRows({ label, rows = 6, compact = false, className }: SkeletonRowsProps) {
  return (
    <LoadingRegion label={label} className={className}>
      <Skeleton className={cn("w-full rounded-rmd bg-surface", compact ? "h-9" : "h-10")} />
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={cn("w-full bg-surface", compact ? "h-11" : "h-14")} />
      ))}
    </LoadingRegion>
  );
}

type SkeletonCardsProps = {
  label: string;
  count?: number;
  /** Tighter rhythm for a card nested inside a page section. */
  compact?: boolean;
  className?: string;
};

/** Stat/card grids: two or four tiles that match the loaded layout. */
export function SkeletonCards({ label, count = 4, compact = false, className }: SkeletonCardsProps) {
  return (
    <LoadingRegion label={label} className={className}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: count }, (_, i) => (
          <Skeleton key={i} className={cn("w-full rounded-rlg bg-surface", compact ? "h-16" : "h-24")} />
        ))}
      </div>
      <Skeleton className="mt-1 h-14 w-full bg-surface" />
    </LoadingRegion>
  );
}

type SkeletonPanelProps = {
  label: string;
  lines?: number;
  /** Tighter rhythm for a panel nested inside a page section. */
  compact?: boolean;
  className?: string;
};

/** Detail pages: a title block plus paragraphs of indeterminate width. */
export function SkeletonPanel({ label, lines = 5, compact = false, className }: SkeletonPanelProps) {
  const widths = ["w-1/3", "w-full", "w-11/12", "w-full", "w-3/4", "w-5/6", "w-full"];
  return (
    <LoadingRegion label={label} className={className}>
      <Skeleton className={cn("rounded-rmd", compact ? "h-6 w-40" : "h-7 w-48")} />
      <Skeleton className={cn("mb-2", compact ? "h-3 w-56" : "h-4 w-72")} />
      {Array.from({ length: compact ? Math.min(lines, 3) : lines }, (_, i) => (
        <Skeleton key={i} className={cn("h-4 bg-surface", widths[i % widths.length])} />
      ))}
      <Skeleton className={cn("mt-2 w-full rounded-rlg bg-surface", compact ? "h-24" : "h-40")} />
    </LoadingRegion>
  );
}
