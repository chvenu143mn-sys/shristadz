import { cn } from "@/utils/cn";

type SkeletonProps = {
  className?: string;
  width?: string;
  height?: string;
  rounded?: "rsm" | "rmd" | "rlg" | "full";
};

export function Skeleton({ className, width, height, rounded = "rsm" }: SkeletonProps) {
  const roundedClass = { rsm: "rounded-rsm", rmd: "rounded-rmd", rlg: "rounded-rlg", full: "rounded-full" }[rounded];
  return (
    <div
      className={cn("skeleton", roundedClass, className)}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
}

export function VideoGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-3 gap-0.5 pt-0.5">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="aspect-[3/4]" rounded="rsm" />
      ))}
    </div>
  );
}

export function DiscoverGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-1.5 px-4 pt-2">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="aspect-[9/14]" rounded="rmd" />
      ))}
    </div>
  );
}

export function FeedSkeleton() {
  return (
    <div className="relative h-[100dvh] w-full bg-bg">
      <Skeleton className="absolute inset-0" rounded="rsm" />
      <div className="absolute inset-x-0 bottom-0 z-chrome flex items-end justify-between gap-3 p-4 pb-[calc(76px+env(safe-area-inset-bottom))]">
        <div className="flex-1 space-y-3">
          <div className="flex items-center gap-2.5">
            <Skeleton width="38px" height="38px" rounded="full" />
            <div className="space-y-1.5">
              <Skeleton width="100px" height="14px" />
              <Skeleton width="70px" height="11px" />
            </div>
          </div>
          <Skeleton width="240px" height="14px" />
          <Skeleton width="200px" height="44px" rounded="rlg" />
        </div>
        <div className="flex flex-col items-center gap-5">
          {[30, 28, 26, 27].map((s, i) => (
            <div key={i} className="flex flex-col items-center gap-1.5">
              <Skeleton width={`${s}px`} height={`${s}px`} rounded="full" />
              <Skeleton width="32px" height="10px" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ListRowSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-4 px-4 pt-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton width="44px" height="44px" rounded="full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton width="60%" height="14px" />
            <Skeleton width="40%" height="11px" />
          </div>
          <Skeleton width="48px" height="48px" rounded="rsm" />
        </div>
      ))}
    </div>
  );
}
