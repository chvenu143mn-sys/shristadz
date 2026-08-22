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

export function DiscoverSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="px-4 pt-2" role="status" aria-label="Loading discover">
      <div className="flex gap-2 pb-2">
        {[80, 96, 72, 88, 64].map((w, i) => (
          <Skeleton key={i} width={`${w}px`} height="32px" rounded="full" className="shrink-0" />
        ))}
      </div>
      <div className="flex gap-1 border-b border-line py-2">
        {[88, 104, 76, 80].map((w, i) => (
          <Skeleton key={i} width={`${w}px`} height="32px" rounded="full" className="shrink-0" />
        ))}
      </div>
      <section className="pt-4">
        <div className="flex h-10 items-center justify-between">
          <Skeleton width="150px" height="18px" />
          <Skeleton width="64px" height="14px" />
        </div>
        <div className="grid grid-cols-[2fr_1fr] gap-2">
          <div className="overflow-hidden rounded-rmd" style={{ aspectRatio: "3 / 4" }}>
            <Skeleton className="h-full w-full" rounded="rmd" />
          </div>
          <div className="flex flex-col gap-2">
            {[0, 1].map((i) => (
              <div key={i} className="flex-1 overflow-hidden rounded-rmd">
                <Skeleton className="h-full w-full" rounded="rmd" />
              </div>
            ))}
          </div>
        </div>
        <div className="mt-3 flex gap-2.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={i < 2 ? "w-[30%] shrink-0 overflow-hidden rounded-rmd" : "w-[22%] shrink-0 overflow-hidden rounded-rmd"}
              style={{ aspectRatio: "3 / 4" }}
            >
              <Skeleton className="h-full w-full" rounded="rmd" />
            </div>
          ))}
        </div>
      </section>
      <section className="pt-7">
        <div className="flex h-10 items-center">
          <Skeleton width="120px" height="18px" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="overflow-hidden rounded-rmd border border-line bg-surface">
              <Skeleton className="aspect-square w-full" rounded="rsm" />
              <div className="space-y-1.5 p-2.5">
                <Skeleton width="90%" height="13px" />
                <Skeleton width="40%" height="13px" />
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="pt-7">
        <div className="pb-3">
          <Skeleton width="220px" height="24px" />
        </div>
        <div className="flex gap-3 pb-1">
          {[0, 1, 2].map((i) => (
            <div key={i} className="w-[150px] shrink-0 space-y-2 rounded-rmd border border-line bg-surface p-3">
              <Skeleton width="48px" height="48px" rounded="full" className="mx-auto" />
              <Skeleton width="80%" height="13px" className="mx-auto" />
              <Skeleton className="h-9 w-full" rounded="rmd" />
            </div>
          ))}
        </div>
      </section>
      <section className="pt-7">
        <div className="flex h-10 items-center">
          <Skeleton width="100px" height="18px" />
        </div>
        <div className="grid grid-cols-2 gap-3 pb-8">
          {Array.from({ length: Math.min(count, 4) }).map((_, i) => (
            <div key={i} className="overflow-hidden rounded-rmd" style={{ aspectRatio: "3 / 4" }}>
              <Skeleton className="h-full w-full" rounded="rmd" />
            </div>
          ))}
        </div>
      </section>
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

export function SavedGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-1.5 px-4 pt-2">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="aspect-[9/14] rounded-rmd bg-surface-2">
          <Skeleton className="h-[140px] w-full" rounded="rmd" />
          <div className="space-y-1.5 p-2">
            <Skeleton width="80%" height="12px" />
            <Skeleton width="50%" height="10px" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SearchRowsSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="space-y-2 px-4 pt-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex h-[72px] items-center gap-3">
          <Skeleton width="48px" height="48px" rounded="rsm" />
          <div className="flex-1 space-y-1.5">
            <Skeleton width="60%" height="14px" />
            <Skeleton width="40%" height="11px" />
          </div>
          <Skeleton width="64px" height="28px" rounded="full" />
        </div>
      ))}
    </div>
  );
}

export function ActivityRowsSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="space-y-2 px-4 pt-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex h-[64px] items-center gap-3">
          <Skeleton width="40px" height="40px" rounded="full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton width="70%" height="13px" />
            <Skeleton width="45%" height="11px" />
          </div>
          <Skeleton width="40px" height="40px" rounded="rsm" />
        </div>
      ))}
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="px-4 pt-6">
      <div className="flex flex-col items-center">
        <Skeleton width="80px" height="80px" rounded="full" />
        <Skeleton width="140px" height="16px" className="mt-3" />
        <Skeleton width="100px" height="12px" className="mt-1.5" />
        <Skeleton width="220px" height="12px" className="mt-3" />
        <Skeleton width="180px" height="12px" className="mt-1.5" />
      </div>
      <div className="mt-5 flex justify-center gap-6">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <Skeleton width="36px" height="16px" />
            <Skeleton width="48px" height="11px" />
          </div>
        ))}
      </div>
      <div className="mt-5 flex justify-center">
        <Skeleton width="64px" height="32px" rounded="full" />
      </div>
      <div className="mt-5 grid grid-cols-3 gap-0.5">
        {Array.from({ length: 9 }).map((_, i) => (
          <Skeleton key={i} className="aspect-[3/4]" rounded="rsm" />
        ))}
      </div>
    </div>
  );
}

export function SettingsListSkeleton() {
  return (
    <div className="space-y-4 px-4 pt-3">
      {[0, 1, 2].map((g) => (
        <div key={g} className="rounded-rmd bg-surface-2 p-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex h-[56px] items-center gap-3 px-2">
              <Skeleton width="40px" height="40px" rounded="rsm" />
              <Skeleton width="40%" height="14px" className="flex-1" />
              <Skeleton width="16px" height="16px" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
